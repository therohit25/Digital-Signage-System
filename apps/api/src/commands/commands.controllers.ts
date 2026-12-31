import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedUser, DeviceCommandResponse, Page } from '@signage/shared-types';
import { type HydratedDocument, Types } from 'mongoose';
import { CurrentUser, Roles } from '../common/auth/decorators.js';
import { PageQueryDto } from '../common/dto/page-query.dto.js';
import { CurrentDevice, ForDevices } from '../devices/device-auth.guard.js';
import type { Device } from '../devices/device.schema.js';
import { VENUE_LIMIT } from '../devices/player.controllers.js';
import { CommandsService } from './commands.service.js';
import { CommandResultDto, SendCommandDto } from './dto/command.dto.js';

@Controller('organizations/:organizationId/devices/:deviceId/commands')
export class CommandsController {
  constructor(private readonly commands: CommandsService) {}

  @Get()
  @Roles('super_admin', 'org_admin')
  list(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('deviceId', ParseObjectIdPipe) deviceId: Types.ObjectId,
    @Query() query: PageQueryDto,
  ): Promise<Page<DeviceCommandResponse>> {
    return this.commands.list(organizationId, deviceId, query);
  }

  @Post()
  @Roles('super_admin', 'org_admin')
  send(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('deviceId', ParseObjectIdPipe) deviceId: Types.ObjectId,
    @Body() dto: SendCommandDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<DeviceCommandResponse> {
    return this.commands.send(organizationId, deviceId, dto.type, actor);
  }
}

@Controller('device/commands')
@ForDevices()
@Throttle(VENUE_LIMIT)
export class CommandResultsController {
  constructor(private readonly commands: CommandsService) {}

  @Post(':commandId/result')
  @HttpCode(HttpStatus.NO_CONTENT)
  complete(
    @CurrentDevice() device: HydratedDocument<Device>,
    @Param('commandId', ParseObjectIdPipe) commandId: Types.ObjectId,
    @Body() dto: CommandResultDto,
  ): Promise<void> {
    return this.commands.complete(device._id, commandId, dto.ok);
  }
}
