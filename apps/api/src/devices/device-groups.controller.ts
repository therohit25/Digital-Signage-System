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
import type { AuthenticatedUser, DeviceGroupResponse, Page } from '@signage/shared-types';
import { Types } from 'mongoose';
import { CurrentUser, Roles } from '../common/auth/decorators.js';
import { PageQueryDto } from '../common/dto/page-query.dto.js';
import { CreateDeviceGroupDto, UpdateDeviceGroupDto } from './dto/device-group.dto.js';
import { DeviceGroupsService } from './device-groups.service.js';

@Controller('organizations/:organizationId/device-groups')
export class DeviceGroupsController {
  constructor(private readonly groups: DeviceGroupsService) {}

  @Get()
  list(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Query() query: PageQueryDto,
  ): Promise<Page<DeviceGroupResponse>> {
    return this.groups.list(organizationId, query);
  }

  @Post()
  @Roles('super_admin', 'org_admin')
  create(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Body() dto: CreateDeviceGroupDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<DeviceGroupResponse> {
    return this.groups.create(organizationId, dto, actor);
  }

  @Patch(':groupId')
  @Roles('super_admin', 'org_admin')
  update(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('groupId', ParseObjectIdPipe) groupId: Types.ObjectId,
    @Body() dto: UpdateDeviceGroupDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<DeviceGroupResponse> {
    return this.groups.update(organizationId, groupId, dto, actor);
  }

  @Delete(':groupId')
  @Roles('super_admin', 'org_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('groupId', ParseObjectIdPipe) groupId: Types.ObjectId,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.groups.delete(organizationId, groupId, actor);
  }
}
