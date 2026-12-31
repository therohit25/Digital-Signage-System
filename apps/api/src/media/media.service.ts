import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import type {
  AuthenticatedUser,
  CreateMediaResponse,
  MediaContentType,
  MediaResponse,
  MediaUrlResponse,
  Page,
} from '@signage/shared-types';
import { type HydratedDocument, type Model, Types } from 'mongoose';
import { AuditService } from '../audit/audit.service.js';
import { UsageChecks } from '../common/database/usage-checks.js';
import { paginate } from '../common/database/paginate.js';
import type { PageQueryDto } from '../common/dto/page-query.dto.js';
import type { Env } from '../config/env.validation.js';
import { ObjectStorage } from '../storage/object-storage.js';
import type { CreateMediaDto, UpdateMediaDto } from './dto/media.dto.js';
import { MediaProcessor } from './media-processor.service.js';
import { MediaAsset } from './media.schema.js';

const MB = 1024 * 1024;
const MAX_IMAGE_SIZE_MB = 20;
const PREVIEW_LIFETIME_SECONDS = 15 * 60;
/** Slow connections need time, though a download only has to begin before the URL expires. */
const DEVICE_URL_LIFETIME_SECONDS = 60 * 60;

const EXTENSIONS: Record<MediaContentType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
};

/** Every query filters by organizationId, which keeps tenants apart. */
@Injectable()
export class MediaService {
  readonly usage = new UsageChecks();
  private readonly logger = new Logger(MediaService.name);

  constructor(
    @InjectModel(MediaAsset.name) private readonly model: Model<MediaAsset>,
    private readonly storage: ObjectStorage,
    private readonly processor: MediaProcessor,
    private readonly audit: AuditService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  list(organizationId: Types.ObjectId, query: PageQueryDto): Promise<Page<MediaResponse>> {
    return paginate(this.model, { organizationId }, query, { createdAt: -1 }, toResponse);
  }

  /** The browser sends the file straight to storage, so it never passes through the API. */
  async create(organizationId: Types.ObjectId, dto: CreateMediaDto): Promise<CreateMediaResponse> {
    this.checkSize(dto);
    const id = new Types.ObjectId();
    const storagePath = `${organizationId.toString()}/${id.toString()}.${EXTENSIONS[dto.contentType]}`;
    const uploadUrl = await this.fromStorage(this.storage.createUploadUrl(storagePath));
    const media = await this.model.create({ ...dto, _id: id, organizationId, storagePath });
    return { media: toResponse(media), uploadUrl };
  }

  /** Starts the check of an uploaded file. Safe to repeat. */
  async complete(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
    actor: AuthenticatedUser,
  ): Promise<MediaResponse> {
    const media = await this.model.findOneAndUpdate(
      { _id: id, organizationId, status: 'uploading' },
      { $set: { status: 'processing' } },
      { returnDocument: 'after' },
    );
    if (!media) return toResponse(await this.get(organizationId, id));

    this.processor.enqueue(media._id);
    await this.record('media.uploaded', media, actor);
    return toResponse(media);
  }

  previewUrl(organizationId: Types.ObjectId, id: Types.ObjectId): Promise<MediaUrlResponse> {
    return this.signedUrl(organizationId, id, PREVIEW_LIFETIME_SECONDS);
  }

  /** The caller must have checked that the device is meant to play this file. */
  deviceUrl(organizationId: Types.ObjectId, id: Types.ObjectId): Promise<MediaUrlResponse> {
    return this.signedUrl(organizationId, id, DEVICE_URL_LIFETIME_SECONDS);
  }

  /** The files among `ids` that can be played, by ID. */
  async findReady(
    organizationId: Types.ObjectId,
    ids: Types.ObjectId[],
  ): Promise<Map<string, MediaResponse>> {
    const media = await this.model.find({ _id: { $in: ids }, organizationId, status: 'ready' });
    return new Map(media.map((item) => [item._id.toString(), toResponse(item)]));
  }

  async update(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
    dto: UpdateMediaDto,
    actor: AuthenticatedUser,
  ): Promise<MediaResponse> {
    const media = await this.model.findOneAndUpdate(
      { _id: id, organizationId },
      { $set: { name: dto.name } },
      { returnDocument: 'after' },
    );
    if (!media) throw notFound();
    await this.record('media.updated', media, actor);
    return toResponse(media);
  }

  async delete(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
    actor: AuthenticatedUser,
  ): Promise<void> {
    await this.usage.assertUnused(organizationId, id);
    const media = await this.get(organizationId, id);
    // The file goes first. If that fails the record stays, and deleting can be tried again.
    await this.fromStorage(this.storage.remove(media.storagePath));
    await this.model.deleteOne({ _id: id, organizationId });
    await this.record('media.deleted', media, actor);
  }

  private async signedUrl(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
    lifetimeSeconds: number,
  ): Promise<MediaUrlResponse> {
    const media = await this.get(organizationId, id);
    if (media.status !== 'ready') throw new ConflictException('This file is not ready');
    const expiresAt = new Date(Date.now() + lifetimeSeconds * 1000);
    const url = await this.fromStorage(
      this.storage.createDownloadUrl(media.storagePath, lifetimeSeconds),
    );
    return { url, expiresAt: expiresAt.toISOString() };
  }

  private async get(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
  ): Promise<HydratedDocument<MediaAsset>> {
    const media = await this.model.findOne({ _id: id, organizationId });
    if (!media) throw notFound();
    return media;
  }

  private checkSize({ contentType, sizeBytes }: CreateMediaDto): void {
    const isVideo = contentType === 'video/mp4';
    const limit = isVideo ? this.config.get('MAX_VIDEO_SIZE_MB', { infer: true }) : MAX_IMAGE_SIZE_MB;
    if (sizeBytes > limit * MB) {
      throw new BadRequestException(`${isVideo ? 'Videos' : 'Images'} can be up to ${limit} MB`);
    }
  }

  private async fromStorage<T>(request: Promise<T>): Promise<T> {
    try {
      return await request;
    } catch (error) {
      this.logger.error(error);
      throw new BadGatewayException('Media storage is not responding correctly. Try again later');
    }
  }

  private record(
    action: 'media.uploaded' | 'media.updated' | 'media.deleted',
    media: HydratedDocument<MediaAsset>,
    actor: AuthenticatedUser,
  ): Promise<void> {
    return this.audit.record({
      action,
      actor,
      organizationId: media.organizationId,
      target: { id: media._id, name: media.name },
    });
  }
}

const notFound = () => new NotFoundException('Media not found');

function toResponse(media: HydratedDocument<MediaAsset>): MediaResponse {
  return {
    id: media._id.toString(),
    name: media.name,
    kind: media.contentType === 'video/mp4' ? 'video' : 'image',
    contentType: media.contentType,
    sizeBytes: media.sizeBytes,
    status: media.status,
    failureReason: media.failureReason,
    width: media.width,
    height: media.height,
    durationSeconds: media.durationSeconds,
    sha256: media.sha256,
    createdAt: media.createdAt.toISOString(),
    updatedAt: media.updatedAt.toISOString(),
  };
}
