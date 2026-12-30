import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { AuthenticatedUser, Page, UserResponse } from '@signage/shared-types';
import type { HydratedDocument, Model, Types } from 'mongoose';
import { AuditService } from '../audit/audit.service.js';
import { definedFields } from '../common/database/defined-fields.js';
import { paginate } from '../common/database/paginate.js';
import type { PageQueryDto } from '../common/dto/page-query.dto.js';
import { SessionsService } from '../sessions/sessions.service.js';
import type { CreateUserDto, ResetPasswordDto, UpdateUserDto } from './dto/user.dto.js';
import { PasswordService } from './password.service.js';
import { User } from './user.schema.js';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private readonly model: Model<User>,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionsService,
    private readonly audit: AuditService,
  ) {}

  // Tenant-scoped: every query filters by organizationId.

  list(organizationId: Types.ObjectId, query: PageQueryDto): Promise<Page<UserResponse>> {
    return paginate(this.model, { organizationId }, query, { name: 1 }, toResponse);
  }

  async create(
    organizationId: Types.ObjectId,
    dto: CreateUserDto,
    actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    const { temporaryPassword, ...fields } = dto;
    const user = await this.model.create({
      ...fields,
      organizationId,
      passwordHash: await this.passwords.hash(temporaryPassword),
    });
    await this.audit.record({
      action: 'user.created',
      actor,
      organizationId,
      target: { id: user._id, name: user.email },
      changes: { role: user.role },
    });
    return toResponse(user);
  }

  async update(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
    dto: UpdateUserDto,
    actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    const changes = definedFields(dto);
    // Keeps an organization from losing its last admin by accident.
    if (id.toString() === actor.id && (changes.role !== undefined || changes.active !== undefined)) {
      throw new ForbiddenException('You cannot change your own role or deactivate yourself');
    }
    const user = await this.model.findOneAndUpdate(
      { _id: id, organizationId },
      { $set: changes },
      { returnDocument: 'after' },
    );
    if (!user) throw new NotFoundException('User not found');
    if (!user.active) await this.sessions.revokeAllForUser(user._id.toString());
    await this.audit.record({
      action: 'user.updated',
      actor,
      organizationId,
      target: { id: user._id, name: user.email },
      changes,
    });
    return toResponse(user);
  }

  async resetPassword(
    organizationId: Types.ObjectId,
    id: Types.ObjectId,
    dto: ResetPasswordDto,
    actor: AuthenticatedUser,
  ): Promise<void> {
    if (id.toString() === actor.id) {
      throw new ForbiddenException('Use "Change password" for your own account');
    }
    const user = await this.model.findOneAndUpdate(
      { _id: id, organizationId },
      {
        $set: {
          passwordHash: await this.passwords.hash(dto.temporaryPassword),
          mustChangePassword: true,
        },
      },
    );
    if (!user) throw new NotFoundException('User not found');
    await this.sessions.revokeAllForUser(user._id.toString());
    await this.audit.record({
      action: 'user.password_reset',
      actor,
      organizationId,
      target: { id: user._id, name: user.email },
    });
  }

  // Not tenant-scoped: for authentication and the command line only.

  async findById(id: string): Promise<UserResponse | null> {
    const user = await this.model.findById(id);
    return user && toResponse(user);
  }

  /** Returns the user only when the password is right, plus who was targeted for the audit log. */
  async checkCredentials(
    email: string,
    password: string,
  ): Promise<{ user: UserResponse | null; valid: boolean }> {
    const user = await this.model.findOne({ email }).select('+passwordHash');
    const valid = await this.passwords.verify(user?.passwordHash, password);
    return { user: user && toResponse(user), valid };
  }

  async setOwnPassword(id: string, password: string): Promise<void> {
    await this.model.updateOne(
      { _id: id },
      { $set: { passwordHash: await this.passwords.hash(password), mustChangePassword: false } },
    );
  }

  async recordLogin(id: string): Promise<void> {
    await this.model.updateOne({ _id: id }, { $set: { lastLoginAt: new Date() } });
  }

  async createSuperAdmin(email: string, name: string, temporaryPassword: string): Promise<void> {
    await this.model.create({
      email,
      name,
      role: 'super_admin',
      passwordHash: await this.passwords.hash(temporaryPassword),
    });
  }
}

function toResponse(user: HydratedDocument<User>): UserResponse {
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    organizationId: user.organizationId?.toString() ?? null,
    active: user.active,
    mustChangePassword: user.mustChangePassword,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}
