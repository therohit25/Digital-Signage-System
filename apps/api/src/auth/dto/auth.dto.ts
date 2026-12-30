import type { ChangePasswordRequest, LoginRequest } from '@signage/shared-types';
import { IsString, MaxLength } from 'class-validator';
import { IsNewPassword, IsNormalizedEmail } from '../../common/validation/decorators.js';

export class LoginDto implements LoginRequest {
  @IsNormalizedEmail()
  email: string;

  @IsString()
  @MaxLength(128)
  password: string;
}

export class ChangePasswordDto implements ChangePasswordRequest {
  @IsString()
  @MaxLength(128)
  currentPassword: string;

  @IsNewPassword()
  newPassword: string;
}
