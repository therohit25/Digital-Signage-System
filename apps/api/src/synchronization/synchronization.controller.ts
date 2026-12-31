import { Controller, Get, Param } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { Throttle } from '@nestjs/throttler';
import type { DeviceManifest, MediaUrlResponse } from '@signage/shared-types';
import { type HydratedDocument, Types } from 'mongoose';
import { CurrentDevice, ForDevices } from '../devices/device-auth.guard.js';
import type { Device } from '../devices/device.schema.js';
import { VENUE_LIMIT } from '../devices/player.controllers.js';
import { SynchronizationService } from './synchronization.service.js';

@Controller('device')
@ForDevices()
@Throttle(VENUE_LIMIT)
export class SynchronizationController {
  constructor(private readonly synchronization: SynchronizationService) {}

  @Get('manifest')
  manifest(@CurrentDevice() device: HydratedDocument<Device>): Promise<DeviceManifest> {
    return this.synchronization.manifest(device);
  }

  @Get('media/:mediaId/url')
  mediaUrl(
    @CurrentDevice() device: HydratedDocument<Device>,
    @Param('mediaId', ParseObjectIdPipe) mediaId: Types.ObjectId,
  ): Promise<MediaUrlResponse> {
    return this.synchronization.mediaUrl(device, mediaId);
  }
}
