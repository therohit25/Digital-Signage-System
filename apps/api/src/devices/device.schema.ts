import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { PlaybackProblem } from '@signage/shared-types';
import { SchemaTypes, type Types } from 'mongoose';

@Schema({ collection: 'devices', timestamps: true })
export class Device {
  @Prop({ type: SchemaTypes.ObjectId, required: true })
  organizationId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  locationId: Types.ObjectId;

  @Prop({ type: String, required: true })
  name: string;

  /** Hash of the token in use. Absent until the TV first uses its token, and after revocation. */
  @Prop({ type: String })
  tokenHash?: string;

  /**
   * Hash of a token sent to the TV but not used yet. It replaces tokenHash on first use,
   * so a lost response never locks the TV out.
   */
  @Prop({ type: String })
  pendingTokenHash?: string;

  @Prop({ type: Date })
  tokenIssuedAt?: Date;

  @Prop({ type: Date, default: null })
  revokedAt: Date | null;

  @Prop({ type: SchemaTypes.ObjectId, default: null })
  groupId: Types.ObjectId | null;

  /** Replaces the playlist of the group. */
  @Prop({ type: SchemaTypes.ObjectId, default: null })
  playlistId: Types.ObjectId | null;

  /** Revision of the manifest that the TV last reported to have. */
  @Prop({ type: String, default: null })
  playlistRevision: string | null;

  /** What the TV last reported to be playing. */
  @Prop({ type: SchemaTypes.ObjectId, default: null })
  activePlaylistId: Types.ObjectId | null;

  @Prop({ type: String, default: null })
  playbackProblem: PlaybackProblem | null;

  @Prop({ type: Date, default: null })
  lastSeenAt: Date | null;

  @Prop({ type: String, default: null })
  playerVersion: string | null;

  @Prop({ type: String, default: null })
  userAgent: string | null;

  @Prop({ type: String, default: null })
  screenSize: string | null;

  createdAt: Date;
  updatedAt: Date;
}

export const DeviceSchema = SchemaFactory.createForClass(Device);
// Case-insensitive within an organization.
DeviceSchema.index(
  { organizationId: 1, name: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } },
);
DeviceSchema.index({ organizationId: 1, locationId: 1 });
DeviceSchema.index({ organizationId: 1, groupId: 1 });
DeviceSchema.index({ organizationId: 1, playlistId: 1 });
DeviceSchema.index({ tokenHash: 1 }, { unique: true, sparse: true });
DeviceSchema.index({ pendingTokenHash: 1 }, { unique: true, sparse: true });
