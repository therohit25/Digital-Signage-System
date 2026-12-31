import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, type Types } from 'mongoose';

/** Members are the devices whose `groupId` points here, so a device is in one group at most. */
@Schema({ collection: 'device_groups', timestamps: true })
export class DeviceGroup {
  @Prop({ type: SchemaTypes.ObjectId, required: true })
  organizationId: Types.ObjectId;

  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: SchemaTypes.ObjectId, default: null })
  playlistId: Types.ObjectId | null;

  createdAt: Date;
  updatedAt: Date;
}

export const DeviceGroupSchema = SchemaFactory.createForClass(DeviceGroup);
// Case-insensitive within an organization.
DeviceGroupSchema.index(
  { organizationId: 1, name: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } },
);
DeviceGroupSchema.index({ organizationId: 1, playlistId: 1 });
