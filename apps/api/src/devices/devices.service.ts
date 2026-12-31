import {
  BadRequestException,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  AuthenticatedUser,
  DeviceIdentity,
  DeviceResponse,
  DeviceStatus,
  Page,
} from '@signage/shared-types';
import { type HydratedDocument, type Model, Types } from 'mongoose';
import { AuditService } from '../audit/audit.service.js';
import { createToken, hashToken } from '../common/auth/tokens.js';
import { definedFields } from '../common/database/defined-fields.js';
import { paginate } from '../common/database/paginate.js';
import type { PageQueryDto } from '../common/dto/page-query.dto.js';
import { LocationsService } from '../locations/locations.service.js';
import { Device } from './device.schema.js';
import type { HeartbeatDto, UpdateDeviceDto } from './dto/device.dto.js';

/** Players report every minute, so this allows for one missed report. */
const ONLINE_WINDOW_MS = 150_000;
const TOKEN_ROTATION_AGE_MS = 30 * 24 * 60 * 60 * 1000;

@Injectable()
export class DevicesService implements OnModuleInit {
  constructor(
    @InjectModel(Device.name) private readonly model: Model<Device>,
    private readonly locations: LocationsService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.locations.addUsageCheck(async (organizationId, locationId) =>
      (await this.model.exists({ organizationId, locationId }))
        ? 'Move or remove the devices at this location first'
        : null,
    );
  }

  // For administrators: every query filters by organizationId.

  async list(organizationId: Types.ObjectId, query: PageQueryDto): Promise<Page<DeviceResponse>> {
    const page = await paginate(this.model, { organizationId }, query, { name: 1 }, (device) => device);
    const names = await this.locations.names(
      organizationId,
      page.items.map((device) => device.locationId),
    );
    return { ...page, items: page.items.map((device) => toResponse(device, names)) };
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
    const device = this.found(await this.model.findOneAndDelete({ _id: id, organizationId }));
    await this.record('device.removed', device, actor);
  }

  record(
    action: 'device.paired' | 'device.updated' | 'device.disconnected' | 'device.removed',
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
    return toResponse(device, await this.locations.names(device.organizationId, [device.locationId]));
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

  async recordHeartbeat(
    device: HydratedDocument<Device>,
    report: HeartbeatDto,
    userAgent: string | undefined,
  ): Promise<void> {
    await this.model.updateOne(
      { _id: device._id },
      { $set: { ...report, userAgent: userAgent?.slice(0, 300) ?? null, lastSeenAt: new Date() } },
      { timestamps: false },
    );
  }

  shouldRotateToken(device: HydratedDocument<Device>): boolean {
    return Date.now() - (device.tokenIssuedAt?.getTime() ?? 0) > TOKEN_ROTATION_AGE_MS;
  }

  async identity(device: HydratedDocument<Device>): Promise<DeviceIdentity> {
    const { id, name, locationName } = await this.toResponse(device);
    return { id, name, locationName };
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

function toResponse(device: HydratedDocument<Device>, locationNames: Map<string, string>): DeviceResponse {
  const locationId = device.locationId.toString();
  return {
    id: device._id.toString(),
    name: device.name,
    locationId,
    locationName: locationNames.get(locationId) ?? '',
    status: statusOf(device),
    lastSeenAt: device.lastSeenAt?.toISOString() ?? null,
    playerVersion: device.playerVersion,
    userAgent: device.userAgent,
    screenSize: device.screenSize,
    createdAt: device.createdAt.toISOString(),
    updatedAt: device.updatedAt.toISOString(),
  };
}

function statusOf(device: Device): DeviceStatus {
  if (device.revokedAt) return 'disconnected';
  if (!device.tokenHash) return 'connecting';
  const lastSeen = device.lastSeenAt?.getTime() ?? 0;
  return Date.now() - lastSeen < ONLINE_WINDOW_MS ? 'online' : 'offline';
}
