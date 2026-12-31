import type { CreateDeviceGroupRequest, UpdateDeviceGroupRequest } from '@signage/shared-types';
import { ArrayMaxSize, IsArray, IsMongoId, IsOptional } from 'class-validator';
import { IsName, Omittable } from '../../common/validation/decorators.js';

class DeviceGroupFields {
  @IsOptional()
  @IsMongoId()
  playlistId?: string | null;

  @Omittable()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsMongoId({ each: true })
  deviceIds?: string[];
}

export class CreateDeviceGroupDto extends DeviceGroupFields implements CreateDeviceGroupRequest {
  @IsName()
  name: string;
}

export class UpdateDeviceGroupDto extends DeviceGroupFields implements UpdateDeviceGroupRequest {
  @Omittable()
  @IsName()
  name?: string;
}
