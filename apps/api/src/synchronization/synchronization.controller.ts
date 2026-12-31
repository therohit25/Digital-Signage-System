import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { Throttle } from '@nestjs/throttler';
import type { DeviceHeartbeatResponse, DeviceManifest, MediaUrlResponse } from '@signage/shared-types';
import { type HydratedDocument, Types } from 'mongoose';
import { CurrentDevice, ForDevices } from '../devices/device-auth.guard.js';
import type { Device } from '../devices/device.schema.js';
import { HeartbeatDto } from '../devices/dto/device.dto.js';
import { VENUE_LIMIT } from '../devices/player.controllers.js';
import { SynchronizationService } from './synchronization.service.js';

@Controller('device')
@ForDevices()
@Throttle(VENUE_LIMIT)
export class SynchronizationController {
  constructor(private readonly synchronization: SynchronizationService) {}

  @Post('heartbeat')
  @HttpCode(HttpStatus.OK)
  heartbeat(
    @CurrentDevice() device: HydratedDocument<Device>,
    @Body() dto: HeartbeatDto,
    @Headers('user-agent') userAgent?: string,
  ): Promise<DeviceHeartbeatResponse> {
    return this.synchronization.heartbeat(device, dto, userAgent);
  }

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
