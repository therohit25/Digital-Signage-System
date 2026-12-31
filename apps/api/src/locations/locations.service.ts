import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { AuthenticatedUser, LocationResponse, Page } from '@signage/shared-types';
import type { HydratedDocument, Model, Types } from 'mongoose';
import { AuditService } from '../audit/audit.service.js';
import { definedFields } from '../common/database/defined-fields.js';
import { paginate } from '../common/database/paginate.js';
import type { PageQueryDto } from '../common/dto/page-query.dto.js';
import type { CreateLocationDto, UpdateLocationDto } from './dto/location.dto.js';
import { Location } from './location.schema.js';

/** Returns why a location is still needed, or null. */
export type LocationUsageCheck = (
  organizationId: Types.ObjectId,
  locationId: Types.ObjectId,
) => Promise<string | null>;

/** Every query filters by organizationId, which keeps tenants apart. */
@Injectable()
export class LocationsService {
  private readonly usageChecks: LocationUsageCheck[] = [];

  constructor(
    @InjectModel(Location.name) private readonly model: Model<Location>,
    private readonly audit: AuditService,
  ) {}

  /** Lets modules that build on locations block a deletion without a circular import. */
  addUsageCheck(check: LocationUsageCheck): void {
    this.usageChecks.push(check);
  }

  async names(organizationId: Types.ObjectId, ids: Types.ObjectId[]): Promise<Map<string, string>> {
    const locations = await this.model.find({ _id: { $in: ids }, organizationId }).select('name');
    return new Map(locations.map((location) => [location._id.toString(), location.name]));
  }

  list(organizationId: Types.ObjectId, query: PageQueryDto): Promise<Page<LocationResponse>> {
    return paginate(this.model, { organizationId }, query, { name: 1 }, toResponse);
  }

  async get(organizationId: Types.ObjectId, id: Types.ObjectId): Promise<LocationResponse> {
    const location = await this.model.findOne({ _id: id, organizationId });
    if (!location) throw new NotFoundException('Location not found');
    return toResponse(location);
  }

  async create(
    organizationId: Types.ObjectId,
    dto: CreateLocationDto,
    actor: AuthenticatedUser,
  ): Promise<LocationResponse> {
    const location = await this.model.create({ ...definedFields(dto), organizationId });
    await this.audit.record({
      action: 'location.created',
      actor,
      organizationId,
      target: { id: location._id, name: location.name },
    });
    return toResponse(location);
  }

  async update(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
    dto: UpdateLocationDto,
    actor: AuthenticatedUser,
  ): Promise<LocationResponse> {
    const changes = definedFields(dto);
    const location = await this.model.findOneAndUpdate(
      { _id: id, organizationId },
      { $set: changes },
      { returnDocument: 'after' },
    );
    if (!location) throw new NotFoundException('Location not found');
    await this.audit.record({
      action: 'location.updated',
      actor,
      organizationId,
      target: { id: location._id, name: location.name },
      changes,
    });
    return toResponse(location);
  }

  async delete(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
    actor: AuthenticatedUser,
  ): Promise<void> {
    for (const check of this.usageChecks) {
      const reason = await check(organizationId, id);
      if (reason) throw new ConflictException(reason);
    }
    const location = await this.model.findOneAndDelete({ _id: id, organizationId });
    if (!location) throw new NotFoundException('Location not found');
    await this.audit.record({
      action: 'location.deleted',
      actor,
      organizationId,
      target: { id: location._id, name: location.name },
    });
  }
}

function toResponse(location: HydratedDocument<Location>): LocationResponse {
  return {
    id: location._id.toString(),
    organizationId: location.organizationId.toString(),
    name: location.name,
    address: location.address,
    timezone: location.timezone,
    createdAt: location.createdAt.toISOString(),
    updatedAt: location.updatedAt.toISOString(),
  };
}
