import type { CreateLocationRequest, UpdateLocationRequest } from '@signage/shared-types';
import { IsTimeZone } from 'class-validator';
import { IsName, IsTrimmedText, Omittable } from '../../common/validation/decorators.js';

export class CreateLocationDto implements CreateLocationRequest {
  @IsName()
  name: string;

  @Omittable()
  @IsTrimmedText(300)
  address?: string;

  @IsTimeZone()
  timezone: string;
}

export class UpdateLocationDto implements UpdateLocationRequest {
  @Omittable()
  @IsName()
  name?: string;

  @Omittable()
  @IsTrimmedText(300)
  address?: string;

  @Omittable()
  @IsTimeZone()
  timezone?: string;
}
