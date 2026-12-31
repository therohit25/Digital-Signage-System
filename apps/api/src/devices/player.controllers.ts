import { Body, Controller, Headers, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type {
  DeviceCredentialsResponse,
  DeviceHeartbeatResponse,
  DevicePairingResponse,
  DevicePairingStatusResponse,
} from '@signage/shared-types';
import type { HydratedDocument } from 'mongoose';
import { Public } from '../common/auth/decorators.js';
import { CurrentDevice, ForDevices } from './device-auth.guard.js';
import { DevicePairingsService } from './device-pairings.service.js';
import type { Device } from './device.schema.js';
import { DevicesService } from './devices.service.js';
import { HeartbeatDto, PairingStatusDto } from './dto/device.dto.js';

/** All TVs at a venue usually share one public IP address. */
const VENUE_LIMIT = { default: { limit: 3_000, ttl: 60_000 } };

@Controller('device-pairings')
@Public()
export class DevicePairingsController {
  constructor(private readonly pairings: DevicePairingsService) {}

  @Post()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  start(): Promise<DevicePairingResponse> {
    return this.pairings.start();
  }

  /** POST rather than GET, to keep the secret out of URLs and logs. */
  @Post('status')
  @Throttle(VENUE_LIMIT)
  @HttpCode(HttpStatus.OK)
  status(@Body() dto: PairingStatusDto): Promise<DevicePairingStatusResponse> {
    return this.pairings.status(dto.secret);
  }
}

@Controller('device')
@ForDevices()
@Throttle(VENUE_LIMIT)
export class DeviceController {
  constructor(private readonly devices: DevicesService) {}

  @Post('heartbeat')
  @HttpCode(HttpStatus.OK)
  async heartbeat(
    @CurrentDevice() device: HydratedDocument<Device>,
    @Body() dto: HeartbeatDto,
    @Headers('user-agent') userAgent?: string,
  ): Promise<DeviceHeartbeatResponse> {
    await this.devices.recordHeartbeat(device, dto, userAgent);
    return {
      device: await this.devices.identity(device),
      rotateCredentials: this.devices.shouldRotateToken(device),
    };
  }

  @Post('credentials/rotate')
  @HttpCode(HttpStatus.OK)
  async rotateCredentials(
    @CurrentDevice() device: HydratedDocument<Device>,
  ): Promise<DeviceCredentialsResponse> {
    return { token: await this.devices.rotateToken(device) };
  }
}
