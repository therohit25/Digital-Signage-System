import type { SaveScheduleRequest, ScheduleTargetType } from '@signage/shared-types';
import { applyDecorators } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsDefined,
  IsIn,
  IsInt,
  IsISO8601,
  IsMongoId,
  Matches,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { IsName } from '../../common/validation/decorators.js';

/** Strict checking also rejects days that do not exist, such as 30 February. */
const IsDay = () =>
  applyDecorators(
    Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '$property must look like 2026-12-31' }),
    IsISO8601({ strict: true }, { message: '$property is not a real date' }),
  );

const IsTime = () =>
  Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: '$property must look like 09:30' });

export class ScheduleTargetDto {
  @IsIn(['device', 'group'])
  type: ScheduleTargetType;

  @IsMongoId()
  id: string;
}

export class SaveScheduleDto implements SaveScheduleRequest {
  @IsName()
  name: string;

  @IsMongoId()
  playlistId: string;

  @IsDefined()
  @ValidateNested()
  @Type(() => ScheduleTargetDto)
  target: ScheduleTargetDto;

  @IsDay()
  startDate: string;

  @ValidateIf((_object, value) => value !== null)
  @IsDay()
  endDate: string | null;

  @IsArray()
  @ArrayNotEmpty({ message: 'Choose at least one weekday' })
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  days: number[];

  @IsTime()
  startTime: string;

  @IsTime()
  endTime: string;

  @IsInt()
  @Min(1)
  @Max(10)
  priority: number;
}
