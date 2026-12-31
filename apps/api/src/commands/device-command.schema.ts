import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { DeviceCommandType } from '@signage/shared-types';
import { SchemaTypes, type Types } from 'mongoose';

const KEEP_SECONDS = 90 * 24 * 60 * 60;

@Schema({ collection: 'device_commands', timestamps: true })
export class DeviceCommandRecord {
  @Prop({ type: SchemaTypes.ObjectId, required: true })
  organizationId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  deviceId: Types.ObjectId;

  @Prop({ type: String, required: true })
  type: DeviceCommandType;

  @Prop({ type: String, required: true })
  requestedBy: string;

  /** After this, the TV no longer gets the command. */
  @Prop({ type: Date, required: true })
  expiresAt: Date;

  /** Whether it worked. Null until the TV answers. */
  @Prop({ type: Boolean, default: null })
  ok: boolean | null;

  @Prop({ type: Date, default: null })
  completedAt: Date | null;

  createdAt: Date;
  updatedAt: Date;
}

export const DeviceCommandSchema = SchemaFactory.createForClass(DeviceCommandRecord);
DeviceCommandSchema.index({ deviceId: 1, createdAt: -1 });
DeviceCommandSchema.index({ createdAt: 1 }, { expireAfterSeconds: KEEP_SECONDS });
