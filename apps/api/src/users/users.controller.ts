import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import type { AuthenticatedUser, Page, UserResponse } from '@signage/shared-types';
import { Types } from 'mongoose';
import { CurrentUser, Roles } from '../common/auth/decorators.js';
import { PageQueryDto } from '../common/dto/page-query.dto.js';
import { CreateUserDto, ResetPasswordDto, UpdateUserDto } from './dto/user.dto.js';
import { UsersService } from './users.service.js';

@Controller('organizations/:organizationId/users')
@Roles('super_admin', 'org_admin')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Query() query: PageQueryDto,
  ): Promise<Page<UserResponse>> {
    return this.users.list(organizationId, query);
  }

  @Post()
  create(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Body() dto: CreateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    return this.users.create(organizationId, dto, actor);
  }

  @Patch(':userId')
  update(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('userId', ParseObjectIdPipe) userId: Types.ObjectId,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    return this.users.update(organizationId, userId, dto, actor);
  }

  @Post(':userId/reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  resetPassword(
    @Param('organizationId', ParseObjectIdPipe) organizationId: Types.ObjectId,
    @Param('userId', ParseObjectIdPipe) userId: Types.ObjectId,
    @Body() dto: ResetPasswordDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.users.resetPassword(organizationId, userId, dto, actor);
  }
}
