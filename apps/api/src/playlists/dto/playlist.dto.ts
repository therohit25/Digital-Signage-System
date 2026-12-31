import type {
  CreatePlaylistRequest,
  SetPlaylistItemsRequest,
  UpdatePlaylistRequest,
} from '@signage/shared-types';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, IsMongoId, Max, Min, ValidateNested } from 'class-validator';
import { IsName, Omittable } from '../../common/validation/decorators.js';

export class CreatePlaylistDto implements CreatePlaylistRequest {
  @IsName()
  name: string;
}

export class UpdatePlaylistDto implements UpdatePlaylistRequest {
  @IsName()
  name: string;
}

export class PlaylistItemDto {
  @IsMongoId()
  mediaId: string;

  @Omittable()
  @IsInt()
  @Min(1)
  @Max(86_400)
  durationSeconds?: number;
}

export class SetPlaylistItemsDto implements SetPlaylistItemsRequest {
  @IsInt()
  @Min(1)
  version: number;

  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => PlaylistItemDto)
  items: PlaylistItemDto[];
}
