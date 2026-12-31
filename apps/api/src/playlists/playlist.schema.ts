import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, type Types } from 'mongoose';

@Schema({ _id: false })
export class PlaylistEntry {
  @Prop({ type: SchemaTypes.ObjectId, required: true })
  mediaId: Types.ObjectId;

  /** Null for videos, which play for their own length. */
  @Prop({ type: Number, default: null })
  durationSeconds: number | null;
}

@Schema({ collection: 'playlists', timestamps: true })
export class Playlist {
  @Prop({ type: SchemaTypes.ObjectId, required: true })
  organizationId: Types.ObjectId;

  @Prop({ type: String, required: true })
  name: string;

  /** Goes up with every change to the items, which tells TVs to synchronize. */
  @Prop({ type: Number, default: 1 })
  version: number;

  @Prop({ type: [SchemaFactory.createForClass(PlaylistEntry)], default: [] })
  items: PlaylistEntry[];

  createdAt: Date;
  updatedAt: Date;
}

export const PlaylistSchema = SchemaFactory.createForClass(Playlist);
// Case-insensitive within an organization.
PlaylistSchema.index(
  { organizationId: 1, name: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } },
);
PlaylistSchema.index({ organizationId: 1, 'items.mediaId': 1 });
