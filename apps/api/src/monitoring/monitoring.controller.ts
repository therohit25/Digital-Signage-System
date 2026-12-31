import { Controller, Get, Param, Query } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import type {
  DeviceResponse,
  DeviceUptime,
  MonitoringSummary,
  OnlinePeriod,
  Page,
} from '@signage/shared-types';
import { Types } from 'mongoose';
import { PageQueryDto } from '../common/dto/page-query.dto.js';
import { MonitoringService } from './monitoring.service.js';

@Controller('organizations/:organizationId')
export class MonitoringController {
  constructor(private readonly monitoring: MonitoringService) {}

  @Get('monitoring/summary')
  summary(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
  ): Promise<MonitoringSummary> {
    return this.monitoring.summary(organizationId);
  }

  @Get('monitoring/attention')
  attention(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Query() query: PageQueryDto,
  ): Promise<Page<DeviceResponse>> {
    return this.monitoring.attention(organizationId, query);
  }

  @Get('devices/:deviceId/history')
  history(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('deviceId', ParseObjectIdPipe) deviceId: Types.ObjectId,
    @Query() query: PageQueryDto,
  ): Promise<Page<OnlinePeriod>> {
    return this.monitoring.history(organizationId, deviceId, query);
  }

  @Get('devices/:deviceId/uptime')
  uptime(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('deviceId', ParseObjectIdPipe) deviceId: Types.ObjectId,
  ): Promise<DeviceUptime> {
    return this.monitoring.uptime(organizationId, deviceId);
  }
}
