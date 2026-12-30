import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { AuthenticatedUser, UserRole } from '@signage/shared-types';
import type { Request } from 'express';

export interface AuthContext {
  user: AuthenticatedUser;
  sessionId: string;
}

export type AuthenticatedRequest = Request & { auth: AuthContext };

export const IS_PUBLIC = 'isPublic';
export const ROLES = 'roles';
export const ALLOW_TEMPORARY_PASSWORD = 'allowTemporaryPassword';

/** Opens a route to everyone. Every other route requires a signed-in user. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Limits a route to these roles. Without it, any signed-in user may call the route. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES, roles);

/** Keeps a route usable for someone who still has to replace a temporary password. */
export const AllowTemporaryPassword = () => SetMetadata(ALLOW_TEMPORARY_PASSWORD, true);

export const Auth = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthContext =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().auth,
);

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().auth.user,
);
