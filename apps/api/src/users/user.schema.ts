import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { UserRole } from '@signage/shared-types';
import { SchemaTypes, type Types } from 'mongoose';

@Schema({ collection: 'users', timestamps: true })
export class User {
  /** Lowercase. Unique across all organizations, because it identifies the user at sign-in. */
  @Prop({ type: String, required: true, unique: true })
  email: string;

  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, enum: ['super_admin', 'org_admin', 'viewer'], required: true })
  role: UserRole;

  /** Null only for super admins. */
  @Prop({ type: SchemaTypes.ObjectId, default: null })
  organizationId: Types.ObjectId | null;

  /** Argon2id. Left out of queries unless asked for. */
  @Prop({ type: String, required: true, select: false })
  passwordHash: string;

  @Prop({ type: Boolean, default: true })
  mustChangePassword: boolean;

  @Prop({ type: Boolean, default: true })
  active: boolean;

  @Prop({ type: Date, default: null })
  lastLoginAt: Date | null;

  createdAt: Date;
  updatedAt: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);
UserSchema.index({ organizationId: 1, name: 1 });
