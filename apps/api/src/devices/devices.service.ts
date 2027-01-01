import {
  BadRequestException,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  AuditAction,
  AuthenticatedUser,
  DeviceIdentity,
  DeviceResponse,
  DeviceStatus,
  MonitoringSummary,
  Page,
} from '@signage/shared-types';
import { type HydratedDocument, type Model, type QueryFilter, Types } from 'mongoose';
import { AuditService } from '../audit/audit.service.js';
import { createToken, hashToken } from '../common/auth/tokens.js';
import { definedFields } from '../common/database/defined-fields.js';
import { paginate } from '../common/database/paginate.js';
import { UsageChecks } from '../common/database/usage-checks.js';
import type { PageQueryDto } from '../common/dto/page-query.dto.js';
import { LocationsService } from '../locations/locations.service.js';
import { type PlaylistReference, PlaylistsService } from '../playlists/playlists.service.js';
import { type DeviceGroupReference, DeviceGroupsService } from './device-groups.service.js';
import { Device } from './device.schema.js';
import type { HeartbeatDto, UpdateDeviceDto } from './dto/device.dto.js';

/** Players report every minute, so this allows for one missed report. */
export const ONLINE_WINDOW_MS = 150_000;
const TOKEN_ROTATION_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** The current manifest revision of each device, by device ID. */
export type RevisionSource = (
  organizationId: Types.ObjectId,
  devices: HydratedDocument<Device>[],
) => Promise<Map<string, string | null>>;

@Injectable()
export class DevicesService implements OnModuleInit {
  readonly usage = new UsageChecks();

  /** Set by SynchronizationModule, which builds on this one. */
  revisions: RevisionSource = async () => new Map();

  constructor(
    @InjectModel(Device.name) private readonly model: Model<Device>,
    private readonly locations: LocationsService,
    private readonly playlists: PlaylistsService,
    private readonly groups: DeviceGroupsService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.locations.usage.add(async (organizationId, locationId) =>
      (await this.model.exists({ organizationId, locationId }))
        ? 'Move or remove the devices at this location first'
        : null,
    );
    this.playlists.usage.add(async (organizationId, playlistId) => {
      const device = await this.model.findOne({ organizationId, playlistId }).select('name');
      return device && `This playlist is assigned to ${device.name}. Assign another one there first`;
    });
  }

  // For administrators: every query filters by organizationId.

  async list(organizationId: Types.ObjectId, query: PageQueryDto): Promise<Page<DeviceResponse>> {
    const page = await paginate(this.model, { organizationId }, query, { name: 1 }, (device) => device);
    return { ...page, items: await this.toResponses(organizationId, page.items) };
  }

  async get(organizationId: Types.ObjectId, id: Types.ObjectId): Promise<DeviceResponse> {
    return this.toResponse(await this.find(organizationId, id));
  }

  async find(organizationId: Types.ObjectId, id: Types.ObjectId): Promise<HydratedDocument<Device>> {
    return this.found(await this.model.findOne({ _id: id, organizationId }));
  }

  async summary(organizationId: Types.ObjectId): Promise<MonitoringSummary> {
    const count = (filter: QueryFilter<Device>) => this.model.countDocuments({ organizationId, ...filter });
    const [online, offline, connecting, disconnected, problems] = await Promise.all([
      count(isOnline()),
      count(isOffline()),
      count({ revokedAt: null, tokenHash: { $exists: false } }),
      count({ revokedAt: { $ne: null } }),
      count({ ...isOnline(), playbackProblem: { $ne: null } }),
    ]);
    return { devices: { online, offline, connecting, disconnected }, problems };
  }

  /** Devices that are offline or cannot play. */
  async needingAttention(
    organizationId: Types.ObjectId,
    query: PageQueryDto,
  ): Promise<Page<DeviceResponse>> {
    const filter = {
      organizationId,
      $or: [isOffline(), { ...isOnline(), playbackProblem: { $ne: null } }],
    };
    const page = await paginate(this.model, filter, query, { name: 1 }, (device) => device);
    return { ...page, items: await this.toResponses(organizationId, page.items) };
  }

  async names(organizationId: Types.ObjectId, ids: Types.ObjectId[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const devices = await this.model.find({ _id: { $in: ids }, organizationId }).select('name');
    return new Map(devices.map((device) => [device._id.toString(), device.name]));
  }

  async assertExists(organizationId: Types.ObjectId, id: string): Promise<void> {
    if (!(await this.model.exists({ _id: id, organizationId }))) {
      throw new BadRequestException('Device not found');
    }
  }

  async create(
    organizationId: Types.ObjectId,
    fields: { name: string; locationId: string },
  ): Promise<HydratedDocument<Device>> {
    await this.checkLocation(organizationId, fields.locationId);
    return this.model.create({ ...fields, organizationId });
  }

  /** Undoes `create` when pairing fails. */
  async discard(device: HydratedDocument<Device>): Promise<void> {
    await this.model.deleteOne({ _id: device._id });
  }

  /** Invalidates the current credentials and allows new ones to be issued. */
  async prepareForPairing(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
  ): Promise<HydratedDocument<Device>> {
    return this.found(
      await this.model.findOneAndUpdate(
        { _id: id, organizationId },
        { $set: { revokedAt: null }, $unset: { tokenHash: 1, pendingTokenHash: 1 } },
        { returnDocument: 'after' },
      ),
    );
  }

  async update(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
    dto: UpdateDeviceDto,
    actor: AuthenticatedUser,
  ): Promise<DeviceResponse> {
    if (dto.locationId !== undefined) await this.checkLocation(organizationId, dto.locationId);
    if (dto.playlistId) await this.playlists.assertExists(organizationId, dto.playlistId);
    if (dto.groupId) await this.groups.assertExists(organizationId, dto.groupId);
    const changes = definedFields(dto);
    const device = this.found(
      await this.model.findOneAndUpdate(
        { _id: id, organizationId },
        { $set: changes },
        { returnDocument: 'after' },
      ),
    );
    const response = await this.toResponse(device);
    await this.record('device.updated', device, actor, {
      ...(dto.name !== undefined && { name: response.name }),
      ...(dto.locationId !== undefined && { location: response.locationName }),
      ...(dto.groupId !== undefined && { group: response.groupName ?? 'none' }),
      ...(dto.playlistId !== undefined && {
        playlist: response.playlistId ? response.playlistName : 'none of its own',
      }),
    });
    return response;
  }

  async disconnect(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const device = this.found(
      await this.model.findOneAndUpdate(
        { _id: id, organizationId },
        { $set: { revokedAt: new Date() }, $unset: { tokenHash: 1, pendingTokenHash: 1 } },
      ),
    );
    await this.record('device.disconnected', device, actor);
  }

  async remove(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
    actor: AuthenticatedUser,
  ): Promise<void> {
    await this.usage.assertUnused(organizationId, id);
    const device = this.found(await this.model.findOneAndDelete({ _id: id, organizationId }));
    await this.record('device.removed', device, actor);
  }

  record(
    action: Extract<AuditAction, `device.${string}`>,
    device: HydratedDocument<Device>,
    actor: AuthenticatedUser,
    changes?: object,
  ): Promise<void> {
    return this.audit.record({
      action,
      actor,
      organizationId: device.organizationId,
      target: { id: device._id, name: device.name },
      changes,
    });
  }

  async toResponse(device: HydratedDocument<Device>): Promise<DeviceResponse> {
    const [response] = await this.toResponses(device.organizationId, [device]);
    return response!;
  }

  private async toResponses(
    organizationId: Types.ObjectId,
    devices: HydratedDocument<Device>[],
  ): Promise<DeviceResponse[]> {
    const groups = await this.groups.references(
      organizationId,
      devices.flatMap((device) => device.groupId ?? []),
    );
    const [locationNames, playlists, revisions] = await Promise.all([
      this.locations.names(
        organizationId,
        devices.map((device) => device.locationId),
      ),
      this.playlists.references(
        organizationId,
        devices.flatMap((device) =>
          [defaultPlaylistId(device, groups), device.activePlaylistId].flatMap((id) => id ?? []),
        ),
      ),
      this.revisions(organizationId, devices),
    ]);
    return devices.map((device) => toResponse(device, { locationNames, groups, playlists, revisions }));
  }

  // For the device itself.

  async authenticate(token: string): Promise<HydratedDocument<Device> | null> {
    const tokenHash = hashToken(token);
    return (
      (await this.model.findOne({ tokenHash })) ??
      (await this.model.findOneAndUpdate(
        { pendingTokenHash: tokenHash },
        { $set: { tokenHash, tokenIssuedAt: new Date() }, $unset: { pendingTokenHash: 1 } },
        { returnDocument: 'after', timestamps: false },
      )) ??
      // A simultaneous request may have activated the token between the two lookups.
      this.model.findOne({ tokenHash })
    );
  }

  /** Issues the first token. Repeatable until the TV uses it; null after that. */
  async issueFirstToken(
    id: Types.ObjectId,
  ): Promise<{ token: string; device: DeviceIdentity } | null> {
    const token = createToken();
    const device = await this.model.findOneAndUpdate(
      { _id: id, tokenHash: { $exists: false }, revokedAt: null },
      { $set: { pendingTokenHash: hashToken(token) } },
      { returnDocument: 'after', timestamps: false },
    );
    return device && { token, device: await this.identity(device) };
  }

  async rotateToken(device: HydratedDocument<Device>): Promise<string> {
    const token = createToken();
    const { matchedCount } = await this.model.updateOne(
      // Matching the token stops a rotation from undoing a revocation made meanwhile.
      { _id: device._id, tokenHash: device.tokenHash },
      { $set: { pendingTokenHash: hashToken(token) } },
      { timestamps: false },
    );
    if (matchedCount === 0) throw new BadRequestException('The credentials have just changed');
    return token;
  }

  /** Stores what the TV says about itself. */
  async report(
    device: HydratedDocument<Device>,
    report: HeartbeatDto,
    userAgent: string | undefined,
  ): Promise<{ device: DeviceIdentity; rotateCredentials: boolean }> {
    await this.model.updateOne(
      { _id: device._id },
      { $set: { ...report, userAgent: userAgent?.slice(0, 300) ?? null, lastSeenAt: new Date() } },
      { timestamps: false },
    );
    const tokenAge = Date.now() - (device.tokenIssuedAt?.getTime() ?? 0);
    return { device: await this.identity(device), rotateCredentials: tokenAge > TOKEN_ROTATION_AGE_MS };
  }

  private async identity(device: HydratedDocument<Device>): Promise<DeviceIdentity> {
    const locationId = device.locationId.toString();
    const names = await this.locations.names(device.organizationId, [device.locationId]);
    return { id: device._id.toString(), name: device.name, locationName: names.get(locationId) ?? '' };
  }

  private async checkLocation(organizationId: Types.ObjectId, locationId: string): Promise<void> {
    const id = new Types.ObjectId(locationId);
    if (!(await this.locations.names(organizationId, [id])).has(locationId.toLowerCase())) {
      throw new BadRequestException('Location not found');
    }
  }

  private found(device: HydratedDocument<Device> | null): HydratedDocument<Device> {
    if (!device) throw new NotFoundException('Device not found');
    return device;
  }
}

/** What a device plays while no schedule applies. */
export const defaultPlaylistId = (
  { playlistId, groupId }: Device,
  groups: Map<string, DeviceGroupReference>,
): Types.ObjectId | null => playlistId ?? groups.get(String(groupId))?.playlistId ?? null;

function toResponse(
  device: HydratedDocument<Device>,
  related: {
    locationNames: Map<string, string>;
    groups: Map<string, DeviceGroupReference>;
    playlists: Map<string, PlaylistReference>;
    revisions: Map<string, string | null>;
  },
): DeviceResponse {
  const locationId = device.locationId.toString();
  const group = related.groups.get(String(device.groupId));
  const playlist = related.playlists.get(String(defaultPlaylistId(device, related.groups)));
  const revision = related.revisions.get(device._id.toString()) ?? null;
  return {
    id: device._id.toString(),
    name: device.name,
    locationId,
    locationName: related.locationNames.get(locationId) ?? '',
    groupId: group?.id ?? null,
    groupName: group?.name ?? null,
    status: statusOf(device),
    playlistId: device.playlistId?.toString() ?? null,
    playlistName: playlist?.name ?? null,
    activePlaylistId: device.activePlaylistId?.toString() ?? null,
    activePlaylistName: related.playlists.get(String(device.activePlaylistId))?.name ?? null,
    playlistUpToDate: revision === null ? null : device.playlistRevision === revision,
    playbackProblem: device.playbackProblem,
    lastSeenAt: device.lastSeenAt?.toISOString() ?? null,
    playerVersion: device.playerVersion,
    userAgent: device.userAgent,
    screenSize: device.screenSize,
    createdAt: device.createdAt.toISOString(),
    updatedAt: device.updatedAt.toISOString(),
  };
}

// The same rules as in `statusOf`, for queries.
const onlineSince = () => new Date(Date.now() - ONLINE_WINDOW_MS);
const isOnline = (): QueryFilter<Device> => ({
  revokedAt: null,
  tokenHash: { $exists: true },
  lastSeenAt: { $gt: onlineSince() },
});
const isOffline = (): QueryFilter<Device> => ({
  revokedAt: null,
  tokenHash: { $exists: true },
  lastSeenAt: { $not: { $gt: onlineSince() } },
});

function statusOf(device: Device): DeviceStatus {
  if (device.revokedAt) return 'disconnected';
  if (!device.tokenHash) return 'connecting';
  const lastSeen = device.lastSeenAt?.getTime() ?? 0;
  return Date.now() - lastSeen < ONLINE_WINDOW_MS ? 'online' : 'offline';
}
