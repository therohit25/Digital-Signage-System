import type {
  CreateOrganizationRequest,
  OrganizationStatus,
  UpdateOrganizationRequest,
} from '@signage/shared-types';
import { IsIn } from 'class-validator';
import { IsName, Omittable } from '../../common/validation/decorators.js';

export class CreateOrganizationDto implements CreateOrganizationRequest {
  @IsName()
  name: string;
}

export class UpdateOrganizationDto implements UpdateOrganizationRequest {
  @Omittable()
  @IsName()
  name?: string;

  @Omittable()
  @IsIn(['active', 'suspended'])
  status?: OrganizationStatus;
}
