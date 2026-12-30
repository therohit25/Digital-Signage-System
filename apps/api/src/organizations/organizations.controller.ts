import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import type { AuthenticatedUser, OrganizationResponse, Page } from '@signage/shared-types';
import { Types } from 'mongoose';
import { CurrentUser, Roles } from '../common/auth/decorators.js';
import { PageQueryDto } from '../common/dto/page-query.dto.js';
import { CreateOrganizationDto, UpdateOrganizationDto } from './dto/organization.dto.js';
import { OrganizationsService } from './organizations.service.js';

@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get()
  @Roles('super_admin')
  list(@Query() query: PageQueryDto): Promise<Page<OrganizationResponse>> {
    return this.organizations.list(query);
  }

  @Post()
  @Roles('super_admin')
  create(
    @Body() dto: CreateOrganizationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<OrganizationResponse> {
    return this.organizations.create(dto, actor);
  }

  @Get(':organizationId')
  get(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
  ): Promise<OrganizationResponse> {
    return this.organizations.get(organizationId);
  }

  @Patch(':organizationId')
  @Roles('super_admin')
  update(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Body() dto: UpdateOrganizationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<OrganizationResponse> {
    return this.organizations.update(organizationId, dto, actor);
  }
}
