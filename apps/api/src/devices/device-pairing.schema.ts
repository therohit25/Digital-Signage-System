import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, type Types } from 'mongoose';

@Schema({ collection: 'device_pairings', timestamps: true })
export class DevicePairing {
  @Prop({ type: String, required: true, unique: true })
  code: string;

  @Prop({ type: String, required: true, unique: true })
  secretHash: string;

  /** Set once an administrator has entered the code, which also uses the code up. */
  @Prop({ type: SchemaTypes.ObjectId, default: null, index: true })
  deviceId: Types.ObjectId | null;

  @Prop({ type: Date, required: true })
  expiresAt: Date;
}

export const DevicePairingSchema = SchemaFactory.createForClass(DevicePairing);
DevicePairingSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
