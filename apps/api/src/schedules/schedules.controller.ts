import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import type { AuthenticatedUser, ScheduleResponse, Page } from '@signage/shared-types';
import { Types } from 'mongoose';
import { CurrentUser, Roles } from '../common/auth/decorators.js';
import { PageQueryDto } from '../common/dto/page-query.dto.js';
import { SaveScheduleDto } from './dto/schedule.dto.js';
import { SchedulesService } from './schedules.service.js';

@Controller('organizations/:organizationId/schedules')
export class SchedulesController {
  constructor(private readonly schedules: SchedulesService) {}

  @Get()
  list(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Query() query: PageQueryDto,
  ): Promise<Page<ScheduleResponse>> {
    return this.schedules.list(organizationId, query);
  }

  @Post()
  @Roles('super_admin', 'org_admin')
  create(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Body() dto: SaveScheduleDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ScheduleResponse> {
    return this.schedules.create(organizationId, dto, actor);
  }

  @Put(':scheduleId')
  @Roles('super_admin', 'org_admin')
  update(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('scheduleId', ParseObjectIdPipe) scheduleId: Types.ObjectId,
    @Body() dto: SaveScheduleDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ScheduleResponse> {
    return this.schedules.update(organizationId, scheduleId, dto, actor);
  }

  @Delete(':scheduleId')
  @Roles('super_admin', 'org_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('scheduleId', ParseObjectIdPipe) scheduleId: Types.ObjectId,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.schedules.delete(organizationId, scheduleId, actor);
  }
}
