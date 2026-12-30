import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { AuthenticatedUser, OrganizationResponse, Page } from '@signage/shared-types';
import type { HydratedDocument, Model, Types } from 'mongoose';
import { AuditService } from '../audit/audit.service.js';
import { definedFields } from '../common/database/defined-fields.js';
import { paginate } from '../common/database/paginate.js';
import type { PageQueryDto } from '../common/dto/page-query.dto.js';
import type { CreateOrganizationDto, UpdateOrganizationDto } from './dto/organization.dto.js';
import { Organization } from './organization.schema.js';

@Injectable()
export class OrganizationsService {
  constructor(
    @InjectModel(Organization.name) private readonly model: Model<Organization>,
    private readonly audit: AuditService,
  ) {}

  list(query: PageQueryDto): Promise<Page<OrganizationResponse>> {
    return paginate(this.model, {}, query, { name: 1 }, toResponse);
  }

  async find(id: Types.ObjectId | string): Promise<OrganizationResponse | null> {
    const organization = await this.model.findById(id);
    return organization && toResponse(organization);
  }

  async get(id: Types.ObjectId): Promise<OrganizationResponse> {
    const organization = await this.find(id);
    if (!organization) throw new NotFoundException('Organization not found');
    return organization;
  }

  async create(dto: CreateOrganizationDto, actor: AuthenticatedUser): Promise<OrganizationResponse> {
    const organization = await this.model.create({ name: dto.name });
    await this.audit.record({
      action: 'organization.created',
      actor,
      organizationId: organization._id,
      target: { id: organization._id, name: organization.name },
    });
    return toResponse(organization);
  }

  async update(
    id: Types.ObjectId,
    dto: UpdateOrganizationDto,
    actor: AuthenticatedUser,
  ): Promise<OrganizationResponse> {
    const changes = definedFields(dto);
    const organization = await this.model.findByIdAndUpdate(
      id,
      { $set: changes },
      { returnDocument: 'after' },
    );
    if (!organization) throw new NotFoundException('Organization not found');
    await this.audit.record({
      action: 'organization.updated',
      actor,
      organizationId: organization._id,
      target: { id: organization._id, name: organization.name },
      changes,
    });
    return toResponse(organization);
  }
}

function toResponse(organization: HydratedDocument<Organization>): OrganizationResponse {
  return {
    id: organization._id.toString(),
    name: organization.name,
    status: organization.status,
    createdAt: organization.createdAt.toISOString(),
    updatedAt: organization.updatedAt.toISOString(),
  };
}
