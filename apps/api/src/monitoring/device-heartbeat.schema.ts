import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { PlaybackProblem } from '@signage/shared-types';
import { SchemaTypes, type Types } from 'mongoose';

const KEEP_SECONDS = 90 * 24 * 60 * 60;

/**
 * An unbroken run of heartbeats in one state. One document per heartbeat would mean
 * 144,000 a day for 100 TVs without telling us more.
 */
@Schema({ collection: 'device_heartbeats' })
export class DeviceHeartbeats {
  @Prop({ type: SchemaTypes.ObjectId, required: true })
  organizationId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  deviceId: Types.ObjectId;

  @Prop({ type: Date, required: true })
  startedAt: Date;

  /** Time of the last heartbeat. */
  @Prop({ type: Date, required: true })
  endedAt: Date;

  @Prop({ type: String, default: null })
  playbackProblem: PlaybackProblem | null;
}

export const DeviceHeartbeatsSchema = SchemaFactory.createForClass(DeviceHeartbeats);
DeviceHeartbeatsSchema.index({ deviceId: 1, endedAt: -1, startedAt: -1 });
DeviceHeartbeatsSchema.index({ endedAt: 1 }, { expireAfterSeconds: KEEP_SECONDS });
