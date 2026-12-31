import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedUser, DeviceResponse, Page } from '@signage/shared-types';
import { Types } from 'mongoose';
import { LimitCredentials } from '../common/auth/credential-limit.js';
import { CurrentUser, Roles } from '../common/auth/decorators.js';
import { PageQueryDto } from '../common/dto/page-query.dto.js';
import { DevicePairingsService } from './device-pairings.service.js';
import { DevicesService } from './devices.service.js';
import { PairDeviceDto, RepairDeviceDto, UpdateDeviceDto } from './dto/device.dto.js';

/** Stops code guessing, while leaving room to set up many TVs in one go. */
const PAIRING_LIMIT = { credentials: { limit: 60, ttl: 15 * 60_000 } };

@Controller('organizations/:organizationId/devices')
export class DevicesController {
  constructor(
    private readonly devices: DevicesService,
    private readonly pairings: DevicePairingsService,
  ) {}

  @Get()
  list(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Query() query: PageQueryDto,
  ): Promise<Page<DeviceResponse>> {
    return this.devices.list(organizationId, query);
  }

  @Get(':deviceId')
  get(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('deviceId', ParseObjectIdPipe) deviceId: Types.ObjectId,
  ): Promise<DeviceResponse> {
    return this.devices.get(organizationId, deviceId);
  }

  @Post()
  @Roles('super_admin', 'org_admin')
  @LimitCredentials()
  @Throttle(PAIRING_LIMIT)
  pair(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Body() dto: PairDeviceDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<DeviceResponse> {
    return this.pairings.pairNewDevice(organizationId, dto, actor);
  }

  @Post(':deviceId/pair')
  @Roles('super_admin', 'org_admin')
  @LimitCredentials()
  @Throttle(PAIRING_LIMIT)
  @HttpCode(HttpStatus.OK)
  repair(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('deviceId', ParseObjectIdPipe) deviceId: Types.ObjectId,
    @Body() dto: RepairDeviceDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<DeviceResponse> {
    return this.pairings.pairExistingDevice(organizationId, deviceId, dto.code, actor);
  }

  @Patch(':deviceId')
  @Roles('super_admin', 'org_admin')
  update(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('deviceId', ParseObjectIdPipe) deviceId: Types.ObjectId,
    @Body() dto: UpdateDeviceDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<DeviceResponse> {
    return this.devices.update(organizationId, deviceId, dto, actor);
  }

  @Post(':deviceId/disconnect')
  @Roles('super_admin', 'org_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  disconnect(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('deviceId', ParseObjectIdPipe) deviceId: Types.ObjectId,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.devices.disconnect(organizationId, deviceId, actor);
  }

  @Delete(':deviceId')
  @Roles('super_admin', 'org_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('deviceId', ParseObjectIdPipe) deviceId: Types.ObjectId,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.devices.remove(organizationId, deviceId, actor);
  }
}
