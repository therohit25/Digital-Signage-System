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
import type { AuthenticatedUser, LocationResponse, Page } from '@signage/shared-types';
import { Types } from 'mongoose';
import { CurrentUser, Roles } from '../common/auth/decorators.js';
import { PageQueryDto } from '../common/dto/page-query.dto.js';
import { CreateLocationDto, UpdateLocationDto } from './dto/location.dto.js';
import { LocationsService } from './locations.service.js';

@Controller('organizations/:organizationId/locations')
export class LocationsController {
  constructor(private readonly locations: LocationsService) {}

  @Get()
  list(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Query() query: PageQueryDto,
  ): Promise<Page<LocationResponse>> {
    return this.locations.list(organizationId, query);
  }

  @Get(':locationId')
  get(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('locationId', ParseObjectIdPipe) locationId: Types.ObjectId,
  ): Promise<LocationResponse> {
    return this.locations.get(organizationId, locationId);
  }

  @Post()
  @Roles('super_admin', 'org_admin')
  create(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Body() dto: CreateLocationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<LocationResponse> {
    return this.locations.create(organizationId, dto, actor);
  }

  @Patch(':locationId')
  @Roles('super_admin', 'org_admin')
  update(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('locationId', ParseObjectIdPipe) locationId: Types.ObjectId,
    @Body() dto: UpdateLocationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<LocationResponse> {
    return this.locations.update(organizationId, locationId, dto, actor);
  }

  @Delete(':locationId')
  @Roles('super_admin', 'org_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('locationId', ParseObjectIdPipe) locationId: Types.ObjectId,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.locations.delete(organizationId, locationId, actor);
  }
}
