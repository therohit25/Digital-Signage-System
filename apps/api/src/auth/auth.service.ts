import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { AuthenticatedUser, LoginResponse, UserResponse } from '@signage/shared-types';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../common/auth/decorators.js';
import { OrganizationsService } from '../organizations/organizations.service.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { UsersService } from '../users/users.service.js';
import type { ChangePasswordDto, LoginDto } from './dto/auth.dto.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly organizations: OrganizationsService,
    private readonly sessions: SessionsService,
    private readonly audit: AuditService,
  ) {}

  async login({ email, password }: LoginDto): Promise<LoginResponse> {
    const { user, valid } = await this.users.checkCredentials(email, password);
    if (!user || !valid) {
      if (user) await this.recordForUser('auth.login_failed', user);
      throw new UnauthorizedException('Incorrect email or password');
    }
    // Only someone who knows the password learns that the account is blocked.
    if (!(await this.mayUseSystem(user))) {
      throw new ForbiddenException('This account is deactivated. Contact your administrator.');
    }

    const { token, expiresAt } = await this.sessions.create(user.id);
    await this.users.recordLogin(user.id);
    await this.recordForUser('auth.login', user);
    return { token, expiresAt: expiresAt.toISOString(), user: toAuthenticatedUser(user) };
  }

  /** Checked on every request, so deactivation and suspension apply immediately. */
  async authenticate(token: string): Promise<AuthContext | null> {
    const session = await this.sessions.find(token);
    const user = session && (await this.users.findById(session.userId));
    if (!user || !(await this.mayUseSystem(user))) return null;
    return { user: toAuthenticatedUser(user), sessionId: session.id };
  }

  async logout({ user, sessionId }: AuthContext): Promise<void> {
    await this.sessions.revoke(sessionId);
    await this.recordForUser('auth.logout', user);
  }

  async changePassword({ user, sessionId }: AuthContext, dto: ChangePasswordDto): Promise<void> {
    const { valid } = await this.users.checkCredentials(user.email, dto.currentPassword);
    if (!valid) throw new BadRequestException('The current password is incorrect');
    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException('The new password must be different from the current one');
    }
    await this.users.setOwnPassword(user.id, dto.newPassword);
    await this.sessions.revokeAllForUser(user.id, sessionId);
    await this.recordForUser('auth.password_changed', user);
  }

  private async mayUseSystem(user: UserResponse): Promise<boolean> {
    if (!user.active) return false;
    if (user.role === 'super_admin') return true;
    if (!user.organizationId) return false;
    return (await this.organizations.find(user.organizationId))?.status === 'active';
  }

  private recordForUser(
    action: 'auth.login' | 'auth.login_failed' | 'auth.logout' | 'auth.password_changed',
    user: Pick<AuthenticatedUser, 'id' | 'email' | 'organizationId'>,
  ): Promise<void> {
    return this.audit.record({
      action,
      actor: user,
      organizationId: user.organizationId,
      target: { id: user.id, name: user.email },
    });
  }
}

function toAuthenticatedUser(user: UserResponse): AuthenticatedUser {
  const { id, email, name, role, organizationId, mustChangePassword } = user;
  return { id, email, name, role, organizationId, mustChangePassword };
}
