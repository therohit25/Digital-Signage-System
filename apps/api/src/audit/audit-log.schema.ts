import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { AuditAction } from '@signage/shared-types';
import { SchemaTypes, type Types } from 'mongoose';

@Schema({ collection: 'audit_logs', timestamps: { createdAt: true, updatedAt: false } })
export class AuditLog {
  /** Null for actions outside any organization, such as a super admin signing in. */
  @Prop({ type: SchemaTypes.ObjectId, default: null })
  organizationId: Types.ObjectId | null;

  @Prop({ type: String, required: true })
  action: AuditAction;

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  actorId: Types.ObjectId;

  /** Copied, so that entries stay readable if the user changes. */
  @Prop({ type: String, required: true })
  actorEmail: string;

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  targetId: Types.ObjectId;

  @Prop({ type: String, required: true })
  targetName: string;

  @Prop({ type: SchemaTypes.Mixed, default: null })
  changes: Record<string, unknown> | null;

  createdAt: Date;
}

export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);
AuditLogSchema.index({ organizationId: 1, createdAt: -1 });
