import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import type {
  AuthenticatedUser,
  CreateMediaResponse,
  MediaResponse,
  MediaUrlResponse,
  Page,
} from '@signage/shared-types';
import { Types } from 'mongoose';
import { CurrentUser, Roles } from '../common/auth/decorators.js';
import { PageQueryDto } from '../common/dto/page-query.dto.js';
import { CreateMediaDto, UpdateMediaDto } from './dto/media.dto.js';
import { MediaService } from './media.service.js';

@Controller('organizations/:organizationId/media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Get()
  list(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Query() query: PageQueryDto,
  ): Promise<Page<MediaResponse>> {
    return this.media.list(organizationId, query);
  }

  @Post()
  @Roles('super_admin', 'org_admin')
  create(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Body() dto: CreateMediaDto,
  ): Promise<CreateMediaResponse> {
    return this.media.create(organizationId, dto);
  }

  @Post(':mediaId/complete')
  @Roles('super_admin', 'org_admin')
  @HttpCode(HttpStatus.ACCEPTED)
  complete(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('mediaId', ParseObjectIdPipe) mediaId: Types.ObjectId,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<MediaResponse> {
    return this.media.complete(organizationId, mediaId, actor);
  }

  @Get(':mediaId/preview-url')
  previewUrl(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('mediaId', ParseObjectIdPipe) mediaId: Types.ObjectId,
  ): Promise<MediaUrlResponse> {
    return this.media.previewUrl(organizationId, mediaId);
  }

  @Patch(':mediaId')
  @Roles('super_admin', 'org_admin')
  update(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('mediaId', ParseObjectIdPipe) mediaId: Types.ObjectId,
    @Body() dto: UpdateMediaDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<MediaResponse> {
    return this.media.update(organizationId, mediaId, dto, actor);
  }

  @Delete(':mediaId')
  @Roles('super_admin', 'org_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('mediaId', ParseObjectIdPipe) mediaId: Types.ObjectId,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.media.delete(organizationId, mediaId, actor);
  }
}
