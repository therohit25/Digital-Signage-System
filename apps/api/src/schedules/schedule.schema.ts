import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { ScheduleTargetType } from '@signage/shared-types';
import { SchemaTypes, type Types } from 'mongoose';

/**
 * Dates and times are stored as people entered them, not in UTC: "9:00 in every store" is a
 * different moment in each time zone, and stays 9:00 when the clocks change.
 */
@Schema({ collection: 'schedules', timestamps: true })
export class Schedule {
  @Prop({ type: SchemaTypes.ObjectId, required: true })
  organizationId: Types.ObjectId;

  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  playlistId: Types.ObjectId;

  @Prop({ type: String, required: true })
  targetType: ScheduleTargetType;

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  targetId: Types.ObjectId;

  @Prop({ type: String, required: true })
  startDate: string;

  @Prop({ type: String, default: null })
  endDate: string | null;

  /** 1 is Monday, 7 is Sunday. In ascending order. */
  @Prop({ type: [Number], default: [1, 2, 3, 4, 5, 6, 7] })
  days: number[];

  @Prop({ type: String, required: true })
  startTime: string;

  @Prop({ type: String, required: true })
  endTime: string;

  @Prop({ type: Number, required: true })
  priority: number;

  createdAt: Date;
  updatedAt: Date;
}

export const ScheduleSchema = SchemaFactory.createForClass(Schedule);
// Case-insensitive within an organization.
ScheduleSchema.index(
  { organizationId: 1, name: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } },
);
ScheduleSchema.index({ organizationId: 1, targetId: 1 });
ScheduleSchema.index({ organizationId: 1, playlistId: 1 });
