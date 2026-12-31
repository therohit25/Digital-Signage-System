import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { MediaContentType, MediaStatus } from '@signage/shared-types';
import { SchemaTypes, type Types } from 'mongoose';

@Schema({ collection: 'media_assets', timestamps: true })
export class MediaAsset {
  @Prop({ type: SchemaTypes.ObjectId, required: true })
  organizationId: Types.ObjectId;

  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, required: true })
  contentType: MediaContentType;

  @Prop({ type: Number, required: true })
  sizeBytes: number;

  /** Location in storage. Never contains the user's file name. */
  @Prop({ type: String, required: true })
  storagePath: string;

  @Prop({ type: String, required: true, default: 'uploading' })
  status: MediaStatus;

  @Prop({ type: String, default: null })
  failureReason: string | null;

  @Prop({ type: Number, default: null })
  width: number | null;

  @Prop({ type: Number, default: null })
  height: number | null;

  @Prop({ type: Number, default: null })
  durationSeconds: number | null;

  @Prop({ type: String, default: null })
  sha256: string | null;

  createdAt: Date;
  updatedAt: Date;
}

export const MediaAssetSchema = SchemaFactory.createForClass(MediaAsset);
MediaAssetSchema.index({ organizationId: 1, createdAt: -1 });
// For resuming checks and clearing abandoned uploads.
MediaAssetSchema.index({ status: 1, createdAt: 1 });
