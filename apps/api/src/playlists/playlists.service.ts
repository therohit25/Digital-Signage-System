import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  AuthenticatedUser,
  ManifestItem,
  ManifestPlaylist,
  Page,
  PlaylistResponse,
  PlaylistSummary,
} from '@signage/shared-types';
import { type HydratedDocument, type Model, Types } from 'mongoose';
import { AuditService } from '../audit/audit.service.js';
import { paginate } from '../common/database/paginate.js';
import { UsageChecks } from '../common/database/usage-checks.js';
import type { PageQueryDto } from '../common/dto/page-query.dto.js';
import { MediaService } from '../media/media.service.js';
import type {
  CreatePlaylistDto,
  SetPlaylistItemsDto,
  UpdatePlaylistDto,
} from './dto/playlist.dto.js';
import { Playlist, type PlaylistEntry } from './playlist.schema.js';

const DEFAULT_IMAGE_SECONDS = 10;

export interface PlaylistReference {
  id: string;
  name: string;
  version: number;
}

/** Identifies the exact content of a playlist. */
export const revisionOf = ({ id, version }: Pick<PlaylistReference, 'id' | 'version'>) =>
  `${id}:${version}`;

/** Every query filters by organizationId, which keeps tenants apart. */
@Injectable()
export class PlaylistsService implements OnModuleInit {
  readonly usage = new UsageChecks();

  constructor(
    @InjectModel(Playlist.name) private readonly model: Model<Playlist>,
    private readonly media: MediaService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.media.usage.add(async (organizationId, mediaId) => {
      const playlist = await this.model
        .findOne({ organizationId, 'items.mediaId': mediaId })
        .select('name');
      return playlist && `This file is used in the playlist ${playlist.name}. Remove it there first`;
    });
  }

  list(organizationId: Types.ObjectId, query: PageQueryDto): Promise<Page<PlaylistSummary>> {
    return paginate(this.model, { organizationId }, query, { name: 1 }, toSummary);
  }

  async get(organizationId: Types.ObjectId, id: Types.ObjectId): Promise<PlaylistResponse> {
    return this.toResponse(await this.find(organizationId, id));
  }

  async create(
    organizationId: Types.ObjectId,
    dto: CreatePlaylistDto,
    actor: AuthenticatedUser,
  ): Promise<PlaylistResponse> {
    const playlist = await this.model.create({ name: dto.name, organizationId });
    await this.record('playlist.created', playlist, actor);
    return this.toResponse(playlist);
  }

  /** A new name does not reach the TVs, so the version stays. */
  async rename(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
    dto: UpdatePlaylistDto,
    actor: AuthenticatedUser,
  ): Promise<PlaylistResponse> {
    const playlist = await this.model.findOneAndUpdate(
      { _id: id, organizationId },
      { $set: { name: dto.name } },
      { returnDocument: 'after' },
    );
    if (!playlist) throw notFound();
    await this.record('playlist.updated', playlist, actor, { name: dto.name });
    return this.toResponse(playlist);
  }

  async setItems(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
    dto: SetPlaylistItemsDto,
    actor: AuthenticatedUser,
  ): Promise<PlaylistResponse> {
    const current = await this.find(organizationId, id);
    if (current.version !== dto.version) throw changedMeanwhile();

    const items = await this.toEntries(organizationId, dto);
    // Saving without a change must not make every TV synchronize.
    if (sameEntries(items, current.items)) return this.toResponse(current);

    const playlist = await this.model.findOneAndUpdate(
      { _id: id, organizationId, version: dto.version },
      { $set: { items }, $inc: { version: 1 } },
      { returnDocument: 'after' },
    );
    if (!playlist) throw changedMeanwhile();
    await this.record('playlist.updated', playlist, actor, { items: items.length });
    return this.toResponse(playlist);
  }

  async delete(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
    actor: AuthenticatedUser,
  ): Promise<void> {
    await this.usage.assertUnused(organizationId, id);
    const playlist = await this.model.findOneAndDelete({ _id: id, organizationId });
    if (!playlist) throw notFound();
    await this.record('playlist.deleted', playlist, actor);
  }

  /** Name and version of the playlists among `ids`, by ID. */
  async references(
    organizationId: Types.ObjectId,
    ids: Types.ObjectId[],
  ): Promise<Map<string, PlaylistReference>> {
    if (ids.length === 0) return new Map();
    const playlists = await this.model.find({ _id: { $in: ids }, organizationId }).select('name version');
    return new Map(
      playlists.map(({ _id, name, version }) => [_id.toString(), { id: _id.toString(), name, version }]),
    );
  }

  /** What a TV needs to play the playlists among `ids` that still exist. */
  async forManifest(organizationId: Types.ObjectId, ids: string[]): Promise<ManifestPlaylist[]> {
    const playlists = await this.model.find({ _id: { $in: ids }, organizationId }).sort({ _id: 1 });
    const media = await this.media.findReady(organizationId, playlists.flatMap(mediaIds));
    return playlists.map((playlist) => ({
      id: playlist._id.toString(),
      items: playlist.items.flatMap((entry): ManifestItem[] => {
        const file = media.get(entry.mediaId.toString());
        if (!file?.sha256) return [];
        const { kind, contentType, sizeBytes, sha256 } = file;
        const durationSeconds = file.durationSeconds ?? entry.durationSeconds ?? DEFAULT_IMAGE_SECONDS;
        return [{ mediaId: file.id, kind, contentType, sizeBytes, sha256, durationSeconds }];
      }),
    }));
  }

  /** Whether any of the playlists uses the file. */
  async contain(
    organizationId: Types.ObjectId,
    ids: string[],
    mediaId: Types.ObjectId,
  ): Promise<boolean> {
    const filter = { _id: { $in: ids }, organizationId, 'items.mediaId': mediaId };
    return (await this.model.exists(filter)) !== null;
  }

  async assertExists(organizationId: Types.ObjectId, id: string): Promise<void> {
    const found = await this.references(organizationId, [new Types.ObjectId(id)]);
    if (found.size === 0) throw new BadRequestException('Playlist not found');
  }

  private async toEntries(
    organizationId: Types.ObjectId,
    { items }: SetPlaylistItemsDto,
  ): Promise<PlaylistEntry[]> {
    const ids = items.map((item) => new Types.ObjectId(item.mediaId));
    const media = await this.media.findReady(organizationId, ids);
    return items.map((item, index) => {
      const mediaId = ids[index]!;
      const file = media.get(mediaId.toString());
      if (!file) {
        throw new BadRequestException(`Item ${index + 1} is no longer available. Remove it and save again`);
      }
      const durationSeconds =
        file.kind === 'video' ? null : (item.durationSeconds ?? DEFAULT_IMAGE_SECONDS);
      return { mediaId, durationSeconds };
    });
  }

  private async toResponse(playlist: HydratedDocument<Playlist>): Promise<PlaylistResponse> {
    const media = await this.media.findReady(playlist.organizationId, mediaIds(playlist));
    return {
      ...toSummary(playlist),
      items: playlist.items.flatMap((entry) => {
        const file = media.get(entry.mediaId.toString());
        if (!file) return [];
        return {
          mediaId: file.id,
          name: file.name,
          kind: file.kind,
          durationSeconds: file.durationSeconds ?? entry.durationSeconds ?? DEFAULT_IMAGE_SECONDS,
        };
      }),
    };
  }

  private async find(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
  ): Promise<HydratedDocument<Playlist>> {
    const playlist = await this.model.findOne({ _id: id, organizationId });
    if (!playlist) throw notFound();
    return playlist;
  }

  private record(
    action: 'playlist.created' | 'playlist.updated' | 'playlist.deleted',
    playlist: HydratedDocument<Playlist>,
    actor: AuthenticatedUser,
    changes?: object,
  ): Promise<void> {
    return this.audit.record({
      action,
      actor,
      organizationId: playlist.organizationId,
      target: { id: playlist._id, name: playlist.name },
      changes,
    });
  }
}

const notFound = () => new NotFoundException('Playlist not found');

const changedMeanwhile = () =>
  new ConflictException('Someone else changed this playlist. Reload the page and try again');

const mediaIds = (playlist: Playlist) => playlist.items.map((entry) => entry.mediaId);

function sameEntries(a: PlaylistEntry[], b: PlaylistEntry[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (entry, index) =>
        entry.mediaId.equals(b[index]!.mediaId) && entry.durationSeconds === b[index]!.durationSeconds,
    )
  );
}

function toSummary(playlist: HydratedDocument<Playlist>): PlaylistSummary {
  return {
    id: playlist._id.toString(),
    name: playlist.name,
    version: playlist.version,
    itemCount: playlist.items.length,
    createdAt: playlist.createdAt.toISOString(),
    updatedAt: playlist.updatedAt.toISOString(),
  };
}
