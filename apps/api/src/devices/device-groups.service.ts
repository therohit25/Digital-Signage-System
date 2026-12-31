import {
  BadRequestException,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { AuthenticatedUser, DeviceGroupResponse, Page } from '@signage/shared-types';
import { type HydratedDocument, type Model, Types } from 'mongoose';
import { AuditService } from '../audit/audit.service.js';
import { definedFields } from '../common/database/defined-fields.js';
import { paginate } from '../common/database/paginate.js';
import { UsageChecks } from '../common/database/usage-checks.js';
import type { PageQueryDto } from '../common/dto/page-query.dto.js';
import { PlaylistsService } from '../playlists/playlists.service.js';
import { DeviceGroup } from './device-group.schema.js';
import { Device } from './device.schema.js';
import type { CreateDeviceGroupDto, UpdateDeviceGroupDto } from './dto/device-group.dto.js';

export interface DeviceGroupReference {
  id: string;
  name: string;
  playlistId: Types.ObjectId | null;
}

/** Every query filters by organizationId, which keeps tenants apart. */
@Injectable()
export class DeviceGroupsService implements OnModuleInit {
  readonly usage = new UsageChecks();

  constructor(
    @InjectModel(DeviceGroup.name) private readonly model: Model<DeviceGroup>,
    @InjectModel(Device.name) private readonly devices: Model<Device>,
    private readonly playlists: PlaylistsService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.playlists.usage.add(async (organizationId, playlistId) => {
      const group = await this.model.findOne({ organizationId, playlistId }).select('name');
      return group && `This playlist is assigned to the group ${group.name}. Assign another one there first`;
    });
  }

  async list(organizationId: Types.ObjectId, query: PageQueryDto): Promise<Page<DeviceGroupResponse>> {
    const page = await paginate(this.model, { organizationId }, query, { name: 1 }, (group) => group);
    return { ...page, items: await this.toResponses(organizationId, page.items) };
  }

  async create(
    organizationId: Types.ObjectId,
    { deviceIds, ...fields }: CreateDeviceGroupDto,
    actor: AuthenticatedUser,
  ): Promise<DeviceGroupResponse> {
    await this.check(organizationId, fields.playlistId, deviceIds);
    const group = await this.model.create({ ...definedFields(fields), organizationId });
    if (deviceIds) await this.setMembers(group, deviceIds);
    return this.finish('device_group.created', group, actor, { ...fields, deviceIds });
  }

  async update(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
    { deviceIds, ...fields }: UpdateDeviceGroupDto,
    actor: AuthenticatedUser,
  ): Promise<DeviceGroupResponse> {
    await this.check(organizationId, fields.playlistId, deviceIds);
    const group = await this.model.findOneAndUpdate(
      { _id: id, organizationId },
      { $set: definedFields(fields) },
      { returnDocument: 'after' },
    );
    if (!group) throw notFound();
    if (deviceIds) await this.setMembers(group, deviceIds);
    return this.finish('device_group.updated', group, actor, { ...fields, deviceIds });
  }

  /** The devices stay, without a group. */
  async delete(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
    actor: AuthenticatedUser,
  ): Promise<void> {
    await this.usage.assertUnused(organizationId, id);
    const group = await this.model.findOneAndDelete({ _id: id, organizationId });
    if (!group) throw notFound();
    await this.devices.updateMany({ organizationId, groupId: id }, { $set: { groupId: null } });
    await this.record('device_group.deleted', group, actor);
  }

  async references(
    organizationId: Types.ObjectId,
    ids: Types.ObjectId[],
  ): Promise<Map<string, DeviceGroupReference>> {
    if (ids.length === 0) return new Map();
    const groups = await this.model.find({ _id: { $in: ids }, organizationId });
    return new Map(
      groups.map(({ _id, name, playlistId }) => [_id.toString(), { id: _id.toString(), name, playlistId }]),
    );
  }

  async assertExists(organizationId: Types.ObjectId, id: string): Promise<void> {
    const found = await this.references(organizationId, [new Types.ObjectId(id)]);
    if (found.size === 0) throw new BadRequestException('Device group not found');
  }

  /** Before anything is written, so that a mistake changes nothing. */
  private async check(
    organizationId: Types.ObjectId,
    playlistId?: string | null,
    deviceIds?: string[],
  ): Promise<void> {
    if (playlistId) await this.playlists.assertExists(organizationId, playlistId);
    if (!deviceIds) return;
    const found = await this.devices.countDocuments({ _id: { $in: deviceIds }, organizationId });
    if (found !== new Set(deviceIds.map((id) => id.toLowerCase())).size) {
      throw new BadRequestException('Some of these devices no longer exist. Reload the page and try again');
    }
  }

  private async setMembers(
    { _id: groupId, organizationId }: HydratedDocument<DeviceGroup>,
    deviceIds: string[],
  ): Promise<void> {
    await this.devices.updateMany(
      { organizationId, groupId, _id: { $nin: deviceIds } },
      { $set: { groupId: null } },
    );
    await this.devices.updateMany({ organizationId, _id: { $in: deviceIds } }, { $set: { groupId } });
  }

  private async finish(
    action: 'device_group.created' | 'device_group.updated',
    group: HydratedDocument<DeviceGroup>,
    actor: AuthenticatedUser,
    dto: UpdateDeviceGroupDto,
  ): Promise<DeviceGroupResponse> {
    const [response] = await this.toResponses(group.organizationId, [group]);
    await this.record(action, group, actor, {
      ...(dto.name !== undefined && { name: group.name }),
      ...(dto.playlistId !== undefined && { playlist: response!.playlistName ?? 'none' }),
      ...(dto.deviceIds !== undefined && { devices: response!.deviceCount }),
    });
    return response!;
  }

  private record(
    action: 'device_group.created' | 'device_group.updated' | 'device_group.deleted',
    group: HydratedDocument<DeviceGroup>,
    actor: AuthenticatedUser,
    changes?: object,
  ): Promise<void> {
    return this.audit.record({
      action,
      actor,
      organizationId: group.organizationId,
      target: { id: group._id, name: group.name },
      changes,
    });
  }

  private async toResponses(
    organizationId: Types.ObjectId,
    groups: HydratedDocument<DeviceGroup>[],
  ): Promise<DeviceGroupResponse[]> {
    const [playlists, counts] = await Promise.all([
      this.playlists.references(
        organizationId,
        groups.flatMap((group) => group.playlistId ?? []),
      ),
      this.devices.aggregate<{ _id: Types.ObjectId; count: number }>([
        { $match: { organizationId, groupId: { $in: groups.map((group) => group._id) } } },
        { $group: { _id: '$groupId', count: { $sum: 1 } } },
      ]),
    ]);
    const countById = new Map(counts.map(({ _id, count }) => [_id.toString(), count]));
    return groups.map((group) => {
      const id = group._id.toString();
      const playlist = playlists.get(String(group.playlistId));
      return {
        id,
        name: group.name,
        playlistId: playlist?.id ?? null,
        playlistName: playlist?.name ?? null,
        deviceCount: countById.get(id) ?? 0,
        createdAt: group.createdAt.toISOString(),
        updatedAt: group.updatedAt.toISOString(),
      };
    });
  }
}

const notFound = () => new NotFoundException('Device group not found');
