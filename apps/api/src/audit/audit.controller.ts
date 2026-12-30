import { Controller, Get, Param, Query } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import type { AuditLogResponse, Page } from '@signage/shared-types';
import { Types } from 'mongoose';
import { Roles } from '../common/auth/decorators.js';
import { PageQueryDto } from '../common/dto/page-query.dto.js';
import { AuditService } from './audit.service.js';

@Controller('organizations/:organizationId/audit-logs')
@Roles('super_admin', 'org_admin')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  list(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Query() query: PageQueryDto,
  ): Promise<Page<AuditLogResponse>> {
    return this.audit.list(organizationId, query);
  }
}
