import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedUser, UserRole } from '@signage/shared-types';
import { isValidObjectId } from 'mongoose';
import {
  ALLOW_TEMPORARY_PASSWORD,
  type AuthenticatedRequest,
  IS_PUBLIC,
  ROLES,
} from '../common/auth/decorators.js';
import { OrganizationsService } from '../organizations/organizations.service.js';
import { AuthService } from './auth.service.js';

/**
 * Runs on every route. Any route with an `:organizationId` parameter is limited to
 * that organization's users and super admins without further code.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
    private readonly organizations: OrganizationsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.metadata<boolean>(IS_PUBLIC, context)) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = /^Bearer (\S+)$/i.exec(request.headers.authorization ?? '')?.[1];
    const auth = token ? await this.auth.authenticate(token) : null;
    if (!auth) throw new UnauthorizedException('Sign in to continue');
    request.auth = auth;

    if (
      auth.user.mustChangePassword &&
      !this.metadata<boolean>(ALLOW_TEMPORARY_PASSWORD, context)
    ) {
      throw new ForbiddenException('Change your temporary password first');
    }

    const { organizationId } = request.params;
    if (organizationId !== undefined) {
      await this.checkOrganization(String(organizationId), auth.user);
    }

    const roles = this.metadata<UserRole[]>(ROLES, context);
    if (roles && !roles.includes(auth.user.role)) {
      throw new ForbiddenException('You do not have permission to do this');
    }
    return true;
  }

  /** Answers 404 for other tenants, so their IDs cannot be probed. */
  private async checkOrganization(organizationId: string, user: AuthenticatedUser): Promise<void> {
    const allowed =
      user.role === 'super_admin'
        ? isValidObjectId(organizationId) && (await this.organizations.find(organizationId)) !== null
        : organizationId === user.organizationId;
    if (!allowed) throw new NotFoundException('Organization not found');
  }

  private metadata<T>(key: string, context: ExecutionContext): T | undefined {
    return this.reflector.getAllAndOverride<T | undefined>(key, [
      context.getHandler(),
      context.getClass(),
    ]);
  }
}
