import type { CreateMediaRequest, MediaContentType, UpdateMediaRequest } from '@signage/shared-types';
import { applyDecorators } from '@nestjs/common';
import { IsIn, IsInt, IsString, Length, Min } from 'class-validator';
import { Transform } from 'class-transformer';

const CONTENT_TYPES: MediaContentType[] = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4'];

/** Longer than other names, because it starts out as the file name. */
const IsMediaName = () =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value)),
    IsString(),
    Length(1, 255),
  );

export class CreateMediaDto implements CreateMediaRequest {
  @IsMediaName()
  name: string;

  @IsIn(CONTENT_TYPES, { message: 'Only JPEG, PNG, WebP and MP4 files are supported' })
  contentType: MediaContentType;

  @IsInt()
  @Min(1, { message: 'The file is empty' })
  sizeBytes: number;
}

export class UpdateMediaDto implements UpdateMediaRequest {
  @IsMediaName()
  name: string;
}
