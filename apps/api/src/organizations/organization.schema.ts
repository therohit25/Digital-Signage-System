import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { OrganizationStatus } from '@signage/shared-types';

@Schema({ collection: 'organizations', timestamps: true })
export class Organization {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, enum: ['active', 'suspended'], default: 'active' })
  status: OrganizationStatus;

  createdAt: Date;
  updatedAt: Date;
}

export const OrganizationSchema = SchemaFactory.createForClass(Organization);
// Case-insensitive.
OrganizationSchema.index({ name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });
