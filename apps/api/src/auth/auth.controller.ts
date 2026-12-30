import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import type { AuthenticatedUser, LoginResponse } from '@signage/shared-types';
import { LimitCredentials } from '../common/auth/credential-limit.js';
import {
  AllowTemporaryPassword,
  Auth,
  type AuthContext,
  CurrentUser,
  Public,
} from '../common/auth/decorators.js';
import { AuthService } from './auth.service.js';
import { ChangePasswordDto, LoginDto } from './dto/auth.dto.js';

@Controller('auth')
@AllowTemporaryPassword()
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @Public()
  @LimitCredentials()
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto): Promise<LoginResponse> {
    return this.auth.login(dto);
  }

  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser): AuthenticatedUser {
    return user;
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Auth() auth: AuthContext): Promise<void> {
    return this.auth.logout(auth);
  }

  @Post('change-password')
  @LimitCredentials()
  @HttpCode(HttpStatus.NO_CONTENT)
  changePassword(@Auth() auth: AuthContext, @Body() dto: ChangePasswordDto): Promise<void> {
    return this.auth.changePassword(auth, dto);
  }
}
