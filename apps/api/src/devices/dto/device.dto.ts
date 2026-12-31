import type {
  DeviceHeartbeatRequest,
  DevicePairingStatusRequest,
  PairDeviceRequest,
  RepairDeviceRequest,
  UpdateDeviceRequest,
} from '@signage/shared-types';
import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsMongoId, IsString, Length, Matches, MaxLength } from 'class-validator';
import { IsName, Omittable } from '../../common/validation/decorators.js';

const IsPairingCode = () =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.replace(/[\s-]/g, '').toUpperCase() : value,
    ),
    IsString(),
    Length(6, 6, { message: 'The pairing code has 6 characters' }),
  );

export class PairDeviceDto implements PairDeviceRequest {
  @IsPairingCode()
  code: string;

  @IsName()
  name: string;

  @IsMongoId()
  locationId: string;
}

export class RepairDeviceDto implements RepairDeviceRequest {
  @IsPairingCode()
  code: string;
}

export class UpdateDeviceDto implements UpdateDeviceRequest {
  @Omittable()
  @IsName()
  name?: string;

  @Omittable()
  @IsMongoId()
  locationId?: string;
}

export class PairingStatusDto implements DevicePairingStatusRequest {
  @IsString()
  @MaxLength(100)
  secret: string;
}

export class HeartbeatDto implements DeviceHeartbeatRequest {
  @IsString()
  @MaxLength(50)
  playerVersion: string;

  @Matches(/^\d{1,5}x\d{1,5}$/)
  screenSize: string;
}
