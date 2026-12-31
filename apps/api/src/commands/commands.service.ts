import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  AuthenticatedUser,
  DeviceCommand,
  DeviceCommandResponse,
  DeviceCommandStatus,
  DeviceCommandType,
  Page,
} from '@signage/shared-types';
import type { HydratedDocument, Model, Types } from 'mongoose';
import { paginate } from '../common/database/paginate.js';
import type { PageQueryDto } from '../common/dto/page-query.dto.js';
import { DevicesService } from '../devices/devices.service.js';
import { DeviceCommandRecord } from './device-command.schema.js';

/** A TV that returns after days must not suddenly restart. */
const LIFETIME_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class CommandsService {
  constructor(
    @InjectModel(DeviceCommandRecord.name) private readonly model: Model<DeviceCommandRecord>,
    private readonly devices: DevicesService,
  ) {}

  async list(
    organizationId: Types.ObjectId,
    deviceId: Types.ObjectId,
    query: PageQueryDto,
  ): Promise<Page<DeviceCommandResponse>> {
    await this.devices.find(organizationId, deviceId);
    return paginate(this.model, { organizationId, deviceId }, query, { createdAt: -1 }, toResponse);
  }

  /** Sending a command that is still waiting returns that one. */
  async send(
    organizationId: Types.ObjectId,
    deviceId: Types.ObjectId,
    type: DeviceCommandType,
    actor: AuthenticatedUser,
  ): Promise<DeviceCommandResponse> {
    const device = await this.devices.find(organizationId, deviceId);
    if (device.revokedAt) throw new ConflictException('This device is not paired');
    const waiting = await this.model.findOne({ ...isWaiting(deviceId), type });
    if (waiting) return toResponse(waiting);

    const command = await this.model.create({
      organizationId,
      deviceId,
      type,
      requestedBy: actor.email,
      expiresAt: new Date(Date.now() + LIFETIME_MS),
    });
    await this.devices.record('device.command_sent', device, actor, { command: type });
    return toResponse(command);
  }

  // For the device itself.

  /** Delivered with every heartbeat until the TV reports a result. */
  async pending(deviceId: Types.ObjectId): Promise<DeviceCommand[]> {
    const commands = await this.model.find(isWaiting(deviceId)).sort({ createdAt: 1 });
    return commands.map(({ _id, type }) => ({ id: _id.toString(), type }));
  }

  /** Safe to repeat: only the first result counts. */
  async complete(deviceId: Types.ObjectId, id: Types.ObjectId, ok: boolean): Promise<void> {
    await this.model.updateOne(
      { _id: id, deviceId, completedAt: null },
      { $set: { ok, completedAt: new Date() } },
    );
  }
}

const isWaiting = (deviceId: Types.ObjectId) => ({
  deviceId,
  completedAt: null,
  expiresAt: { $gt: new Date() },
});

function toResponse(command: HydratedDocument<DeviceCommandRecord>): DeviceCommandResponse {
  return {
    id: command._id.toString(),
    type: command.type,
    status: statusOf(command),
    requestedBy: command.requestedBy,
    createdAt: command.createdAt.toISOString(),
    completedAt: command.completedAt?.toISOString() ?? null,
  };
}

function statusOf({ completedAt, ok, expiresAt }: DeviceCommandRecord): DeviceCommandStatus {
  if (completedAt) return ok ? 'done' : 'failed';
  return expiresAt.getTime() > Date.now() ? 'pending' : 'expired';
}
