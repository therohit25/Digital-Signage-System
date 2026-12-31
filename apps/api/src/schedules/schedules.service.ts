import {
  BadRequestException,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { AuthenticatedUser, Page, ScheduleResponse } from '@signage/shared-types';
import { type HydratedDocument, type Model, Types } from 'mongoose';
import { AuditService } from '../audit/audit.service.js';
import { paginate } from '../common/database/paginate.js';
import type { PageQueryDto } from '../common/dto/page-query.dto.js';
import { DeviceGroupsService } from '../devices/device-groups.service.js';
import { DevicesService } from '../devices/devices.service.js';
import { PlaylistsService } from '../playlists/playlists.service.js';
import type { SaveScheduleDto } from './dto/schedule.dto.js';
import { Schedule } from './schedule.schema.js';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_MS = 24 * 60 * 60 * 1000;
/** Covers every time zone, plus a last night that runs into the next day. */
const KEEP_AFTER_END_DAYS = 2;
/** TVs store a schedule this long ahead, so they can be offline without filling up early. */
const SEND_AHEAD_DAYS = 14;

/** Every query filters by organizationId, which keeps tenants apart. */
@Injectable()
export class SchedulesService implements OnModuleInit {
  constructor(
    @InjectModel(Schedule.name) private readonly model: Model<Schedule>,
    private readonly devices: DevicesService,
    private readonly groups: DeviceGroupsService,
    private readonly playlists: PlaylistsService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    const usedBy =
      (what: string, field: 'playlistId' | 'targetId') =>
      async (organizationId: Types.ObjectId, id: Types.ObjectId) => {
        const schedule = await this.model.findOne({ organizationId, [field]: id }).select('name');
        return schedule && `This ${what} is used in the schedule ${schedule.name}. Change that first`;
      };
    this.playlists.usage.add(usedBy('playlist', 'playlistId'));
    this.devices.usage.add(usedBy('device', 'targetId'));
    this.groups.usage.add(usedBy('group', 'targetId'));
  }

  async list(organizationId: Types.ObjectId, query: PageQueryDto): Promise<Page<ScheduleResponse>> {
    const page = await paginate(this.model, { organizationId }, query, { name: 1 }, (schedule) => schedule);
    return { ...page, items: await this.toResponses(organizationId, page.items) };
  }

  async create(
    organizationId: Types.ObjectId,
    dto: SaveScheduleDto,
    actor: AuthenticatedUser,
  ): Promise<ScheduleResponse> {
    const fields = await this.toFields(organizationId, dto);
    return this.finish('schedule.created', await this.model.create({ ...fields, organizationId }), actor);
  }

  async update(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
    dto: SaveScheduleDto,
    actor: AuthenticatedUser,
  ): Promise<ScheduleResponse> {
    const schedule = await this.model.findOneAndUpdate(
      { _id: id, organizationId },
      { $set: await this.toFields(organizationId, dto) },
      { returnDocument: 'after' },
    );
    if (!schedule) throw notFound();
    return this.finish('schedule.updated', schedule, actor);
  }

  async delete(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const schedule = await this.model.findOneAndDelete({ _id: id, organizationId });
    if (!schedule) throw notFound();
    await this.record('schedule.deleted', schedule, actor);
  }

  /**
   * Current and upcoming schedules of these devices and groups, most important first:
   * by priority, then schedules for a single device, then the newest.
   */
  async relevant(
    organizationId: Types.ObjectId,
    targetIds: Types.ObjectId[],
  ): Promise<HydratedDocument<Schedule>[]> {
    if (targetIds.length === 0) return [];
    const schedules = await this.model.find({
      organizationId,
      targetId: { $in: targetIds },
      startDate: { $lte: dayFromNow(SEND_AHEAD_DAYS) },
      $or: [{ endDate: null }, { endDate: { $gte: dayFromNow(-KEEP_AFTER_END_DAYS) } }],
    });
    return schedules.sort(
      (a, b) =>
        b.priority - a.priority ||
        Number(b.targetType === 'device') - Number(a.targetType === 'device') ||
        b.createdAt.getTime() - a.createdAt.getTime() ||
        b._id.toString().localeCompare(a._id.toString()),
    );
  }

  private async toFields(organizationId: Types.ObjectId, { target, ...fields }: SaveScheduleDto) {
    if (fields.endDate !== null && fields.endDate < fields.startDate) {
      throw new BadRequestException('The end date is before the start date');
    }
    await this.playlists.assertExists(organizationId, fields.playlistId);
    if (target.type === 'group') await this.groups.assertExists(organizationId, target.id);
    else await this.devices.assertExists(organizationId, target.id);
    return { ...fields, days: fields.days.toSorted(), targetType: target.type, targetId: target.id };
  }

  private async finish(
    action: 'schedule.created' | 'schedule.updated',
    schedule: HydratedDocument<Schedule>,
    actor: AuthenticatedUser,
  ): Promise<ScheduleResponse> {
    const [response] = await this.toResponses(schedule.organizationId, [schedule]);
    const { playlistName, target, startDate, endDate, days, startTime, endTime, priority } = response!;
    await this.record(action, schedule, actor, {
      playlist: playlistName,
      [target.type]: target.name,
      dates: `${startDate} to ${endDate ?? 'no end'}`,
      weekdays: days.map((day) => WEEKDAYS[day - 1]).join(' '),
      times: `${startTime} to ${endTime}`,
      priority,
    });
    return response!;
  }

  private record(
    action: 'schedule.created' | 'schedule.updated' | 'schedule.deleted',
    schedule: HydratedDocument<Schedule>,
    actor: AuthenticatedUser,
    changes?: object,
  ): Promise<void> {
    return this.audit.record({
      action,
      actor,
      organizationId: schedule.organizationId,
      target: { id: schedule._id, name: schedule.name },
      changes,
    });
  }

  private async toResponses(
    organizationId: Types.ObjectId,
    schedules: HydratedDocument<Schedule>[],
  ): Promise<ScheduleResponse[]> {
    const targets = (type: Schedule['targetType']) =>
      schedules.filter(({ targetType }) => targetType === type).map(({ targetId }) => targetId);
    const [playlists, groups, deviceNames] = await Promise.all([
      this.playlists.references(
        organizationId,
        schedules.map(({ playlistId }) => playlistId),
      ),
      this.groups.references(organizationId, targets('group')),
      this.devices.names(organizationId, targets('device')),
    ]);
    return schedules.map((schedule) => {
      const playlistId = schedule.playlistId.toString();
      const id = schedule.targetId.toString();
      const { targetType: type, name, startDate, endDate, days, startTime, endTime, priority } = schedule;
      return {
        id: schedule._id.toString(),
        name,
        playlistId,
        playlistName: playlists.get(playlistId)?.name ?? '',
        target: {
          type,
          id,
          name: (type === 'group' ? groups.get(id)?.name : deviceNames.get(id)) ?? '',
        },
        startDate,
        endDate,
        days: [...days],
        startTime,
        endTime,
        priority,
        createdAt: schedule.createdAt.toISOString(),
        updatedAt: schedule.updatedAt.toISOString(),
      };
    });
  }
}

const notFound = () => new NotFoundException('Schedule not found');

const dayFromNow = (days: number) => new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);
