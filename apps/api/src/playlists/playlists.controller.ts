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
  Put,
  Query,
} from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import type { AuthenticatedUser, Page, PlaylistResponse, PlaylistSummary } from '@signage/shared-types';
import { Types } from 'mongoose';
import { CurrentUser, Roles } from '../common/auth/decorators.js';
import { PageQueryDto } from '../common/dto/page-query.dto.js';
import { CreatePlaylistDto, SetPlaylistItemsDto, UpdatePlaylistDto } from './dto/playlist.dto.js';
import { PlaylistsService } from './playlists.service.js';

@Controller('organizations/:organizationId/playlists')
export class PlaylistsController {
  constructor(private readonly playlists: PlaylistsService) {}

  @Get()
  list(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Query() query: PageQueryDto,
  ): Promise<Page<PlaylistSummary>> {
    return this.playlists.list(organizationId, query);
  }

  @Get(':playlistId')
  get(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('playlistId', ParseObjectIdPipe) playlistId: Types.ObjectId,
  ): Promise<PlaylistResponse> {
    return this.playlists.get(organizationId, playlistId);
  }

  @Post()
  @Roles('super_admin', 'org_admin')
  create(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Body() dto: CreatePlaylistDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PlaylistResponse> {
    return this.playlists.create(organizationId, dto, actor);
  }

  @Patch(':playlistId')
  @Roles('super_admin', 'org_admin')
  rename(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('playlistId', ParseObjectIdPipe) playlistId: Types.ObjectId,
    @Body() dto: UpdatePlaylistDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PlaylistResponse> {
    return this.playlists.rename(organizationId, playlistId, dto, actor);
  }

  @Put(':playlistId/items')
  @Roles('super_admin', 'org_admin')
  setItems(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('playlistId', ParseObjectIdPipe) playlistId: Types.ObjectId,
    @Body() dto: SetPlaylistItemsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PlaylistResponse> {
    return this.playlists.setItems(organizationId, playlistId, dto, actor);
  }

  @Delete(':playlistId')
  @Roles('super_admin', 'org_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('playlistId', ParseObjectIdPipe) playlistId: Types.ObjectId,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.playlists.delete(organizationId, playlistId, actor);
  }
}
