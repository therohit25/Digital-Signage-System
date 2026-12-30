import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, MaxLength, ValidateIf } from 'class-validator';

/** The field may be left out but not null, unlike class-validator's IsOptional. */
export const Omittable = () => ValidateIf((_object, value) => value !== undefined);

const Trim = () =>
  Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value));

export const IsName = () => applyDecorators(Trim(), IsString(), Length(1, 100));

export const IsTrimmedText = (max: number) => applyDecorators(Trim(), IsString(), MaxLength(max));

/** Lowercased, so that addresses compare and stay unique regardless of case. */
export const IsNormalizedEmail = () =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.trim().toLowerCase() : value,
    ),
    IsEmail(),
    MaxLength(254),
  );

export const IsNewPassword = () => applyDecorators(IsString(), Length(12, 128));
