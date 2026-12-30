import type {
  CreateUserRequest,
  OrganizationRole,
  ResetPasswordRequest,
  UpdateUserRequest,
} from '@signage/shared-types';
import { IsBoolean, IsIn } from 'class-validator';
import {
  IsName,
  IsNewPassword,
  IsNormalizedEmail,
  Omittable,
} from '../../common/validation/decorators.js';

/** Super admins are created only from the command line. */
const ORGANIZATION_ROLES: OrganizationRole[] = ['org_admin', 'viewer'];

export class CreateUserDto implements CreateUserRequest {
  @IsNormalizedEmail()
  email: string;

  @IsName()
  name: string;

  @IsIn(ORGANIZATION_ROLES)
  role: OrganizationRole;

  @IsNewPassword()
  temporaryPassword: string;
}

export class UpdateUserDto implements UpdateUserRequest {
  @Omittable()
  @IsName()
  name?: string;

  @Omittable()
  @IsIn(ORGANIZATION_ROLES)
  role?: OrganizationRole;

  @Omittable()
  @IsBoolean()
  active?: boolean;
}

export class ResetPasswordDto implements ResetPasswordRequest {
  @IsNewPassword()
  temporaryPassword: string;
}
