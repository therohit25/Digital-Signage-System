import { createHash } from 'node:crypto';
import { Injectable, NotFoundException, type OnModuleInit } from '@nestjs/common';
import type { DeviceHeartbeatResponse, DeviceManifest, MediaUrlResponse } from '@signage/shared-types';
import type { HydratedDocument, Types } from 'mongoose';
import { CommandsService } from '../commands/commands.service.js';
import { DeviceGroupsService } from '../devices/device-groups.service.js';
import type { Device } from '../devices/device.schema.js';
import { defaultPlaylistId, DevicesService } from '../devices/devices.service.js';
import type { HeartbeatDto } from '../devices/dto/device.dto.js';
import { LocationsService } from '../locations/locations.service.js';
import { MediaService } from '../media/media.service.js';
import { MonitoringService } from '../monitoring/monitoring.service.js';
import { PlaylistsService, revisionOf } from '../playlists/playlists.service.js';
import { SchedulesService } from '../schedules/schedules.service.js';

/** A manifest before the items of its playlists are looked up. */
type Plan = Omit<DeviceManifest, 'playlists'> & { playlistIds: string[] };

/** Decides what a TV plays, and gives it access to exactly that. */
@Injectable()
export class SynchronizationService implements OnModuleInit {
  constructor(
    private readonly devices: DevicesService,
    private readonly groups: DeviceGroupsService,
    private readonly locations: LocationsService,
    private readonly playlists: PlaylistsService,
    private readonly schedules: SchedulesService,
    private readonly media: MediaService,
    private readonly commands: CommandsService,
    private readonly monitoring: MonitoringService,
  ) {}

  onModuleInit(): void {
    this.devices.revisions = async (organizationId, devices) => {
      const plans = await this.plans(organizationId, devices);
      return new Map(devices.map(({ _id }, index) => [_id.toString(), plans[index]!.revision]));
    };
  }

  async heartbeat(
    device: HydratedDocument<Device>,
    report: HeartbeatDto,
    userAgent: string | undefined,
  ): Promise<DeviceHeartbeatResponse> {
    const [answer, { revision }, commands] = await Promise.all([
      this.devices.report(device, report, userAgent),
      this.plan(device),
      this.commands.pending(device._id),
      this.monitoring.record(device, report.playbackProblem),
    ]);
    return { ...answer, playlistRevision: revision, commands, serverTime: new Date().toISOString() };
  }

  async manifest(device: HydratedDocument<Device>): Promise<DeviceManifest> {
    const { playlistIds, ...plan } = await this.plan(device);
    // Read after the plan: a change in between leaves an old revision, so the TV asks again.
    return { ...plan, playlists: await this.playlists.forManifest(device.organizationId, playlistIds) };
  }

  /** URLs are issued one by one, right before each download, so they cannot expire in a queue. */
  async mediaUrl(device: HydratedDocument<Device>, mediaId: Types.ObjectId): Promise<MediaUrlResponse> {
    const { organizationId } = device;
    const { playlistIds } = await this.plan(device);
    if (!(await this.playlists.contain(organizationId, playlistIds, mediaId))) {
      throw new NotFoundException('This file is not part of an assigned playlist');
    }
    return this.media.deviceUrl(organizationId, mediaId);
  }

  private async plan(device: HydratedDocument<Device>): Promise<Plan> {
    const [plan] = await this.plans(device.organizationId, [device]);
    return plan!;
  }

  /** In the order of `devices`. Needs the same few queries for one device as for many. */
  private async plans(
    organizationId: Types.ObjectId,
    devices: HydratedDocument<Device>[],
  ): Promise<Plan[]> {
    const groupIds = devices.flatMap((device) => device.groupId ?? []);
    const [groups, schedules, timezones] = await Promise.all([
      this.groups.references(organizationId, groupIds),
      this.schedules.relevant(organizationId, [...devices.map(({ _id }) => _id), ...groupIds]),
      this.locations.timezones(
        organizationId,
        devices.map((device) => device.locationId),
      ),
    ]);
    const defaults = devices.map((device) => defaultPlaylistId(device, groups));
    const playlists = await this.playlists.references(organizationId, [
      ...defaults.flatMap((id) => id ?? []),
      ...schedules.map(({ playlistId }) => playlistId),
    ]);

    return devices.map((device, index) => {
      const own = schedules.filter(
        ({ targetId, playlistId }) =>
          (targetId.equals(device._id) || (device.groupId && targetId.equals(device.groupId))) &&
          playlists.has(playlistId.toString()),
      );
      const content = {
        timezone: timezones.get(device.locationId.toString()) ?? 'UTC',
        defaultPlaylistId: playlists.get(String(defaults[index]))?.id ?? null,
        schedules: own.map(({ playlistId, startDate, endDate, days, startTime, endTime }) => ({
          playlistId: playlistId.toString(),
          startDate,
          endDate,
          days: [...days],
          startTime,
          endTime,
        })),
      };
      const playlistIds = [
        ...new Set([content.defaultPlaylistId, ...content.schedules.map(({ playlistId }) => playlistId)]),
      ].filter((id) => id !== null);
      const versions = playlistIds.map((id) => revisionOf(playlists.get(id)!));
      const revision = playlistIds.length > 0 ? digest([content, versions]) : null;
      return { revision, ...content, playlistIds };
    });
  }
}

const digest = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 32);
