import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  DeviceResponse,
  DeviceUptime,
  MonitoringSummary,
  OnlinePeriod,
  Page,
  PlaybackProblem,
} from '@signage/shared-types';
import type { HydratedDocument, Model, Types } from 'mongoose';
import { paginate } from '../common/database/paginate.js';
import type { PageQueryDto } from '../common/dto/page-query.dto.js';
import type { Device } from '../devices/device.schema.js';
import { DevicesService, ONLINE_WINDOW_MS } from '../devices/devices.service.js';
import { DeviceHeartbeats } from './device-heartbeat.schema.js';

/** When the state changes, one period ends at the moment the next begins, so the start decides. */
const NEWEST_FIRST = { endedAt: -1, startedAt: -1 } as const;
const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class MonitoringService {
  private readonly logger = new Logger(MonitoringService.name);

  constructor(
    @InjectModel(DeviceHeartbeats.name) private readonly model: Model<DeviceHeartbeats>,
    private readonly devices: DevicesService,
  ) {}

  /** Never throws: TVs must keep working when their history cannot be written. */
  async record(
    { _id: deviceId, organizationId }: HydratedDocument<Device>,
    playbackProblem: PlaybackProblem | null,
  ): Promise<void> {
    try {
      const now = new Date();
      const last = await this.model.findOne({ deviceId }).sort(NEWEST_FIRST);
      const continues = last !== null && isRecent(last.endedAt);
      // Also when the state has changed, so that no gap appears between the two.
      if (continues) await this.model.updateOne({ _id: last._id }, { $max: { endedAt: now } });
      if (continues && last.playbackProblem === playbackProblem) return;
      await this.model.create({ organizationId, deviceId, startedAt: now, endedAt: now, playbackProblem });
    } catch (error) {
      this.logger.error(error, `Could not record a heartbeat of ${deviceId.toString()}`);
    }
  }

  summary(organizationId: Types.ObjectId): Promise<MonitoringSummary> {
    return this.devices.summary(organizationId);
  }

  attention(organizationId: Types.ObjectId, query: PageQueryDto): Promise<Page<DeviceResponse>> {
    return this.devices.needingAttention(organizationId, query);
  }

  async history(
    organizationId: Types.ObjectId,
    deviceId: Types.ObjectId,
    query: PageQueryDto,
  ): Promise<Page<OnlinePeriod>> {
    await this.devices.find(organizationId, deviceId);
    const newest = await this.model.findOne({ organizationId, deviceId }).sort(NEWEST_FIRST);
    return paginate(
      this.model,
      { organizationId, deviceId },
      query,
      NEWEST_FIRST,
      ({ _id, startedAt, endedAt, playbackProblem }) => ({
        startedAt: startedAt.toISOString(),
        endedAt: newest?._id.equals(_id) && isRecent(endedAt) ? null : endedAt.toISOString(),
        playbackProblem,
      }),
    );
  }

  async uptime(organizationId: Types.ObjectId, deviceId: Types.ObjectId): Promise<DeviceUptime> {
    await this.devices.find(organizationId, deviceId);
    const now = Date.now();
    const [first, periods] = await Promise.all([
      this.model.findOne({ organizationId, deviceId }).sort({ endedAt: 1 }),
      this.model
        .find({ organizationId, deviceId, endedAt: { $gte: new Date(now - 7 * DAY_MS) } })
        .select('startedAt endedAt')
        .sort({ endedAt: 1, startedAt: 1 })
        .lean(),
    ]);
    if (!first) return { day: null, week: null };

    const share = (length: number) => {
      // Time before the first connection does not count as offline.
      const from = Math.max(now - length, first.startedAt.getTime());
      const online = periods.reduce((sum, { startedAt, endedAt }, index) => {
        const continues = index === periods.length - 1 && isRecent(endedAt);
        const end = continues ? now : endedAt.getTime();
        return sum + Math.max(0, end - Math.max(startedAt.getTime(), from));
      }, 0);
      return now > from ? Math.min(1, online / (now - from)) : 1;
    };
    return { day: share(DAY_MS), week: share(7 * DAY_MS) };
  }
}

const isRecent = (time: Date) => Date.now() - time.getTime() < ONLINE_WINDOW_MS;
