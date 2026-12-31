import type { MediaContentType, MediaKind } from './media.js';
import type { ScheduleWindow } from './schedules.js';

export interface PlaylistSummary {
  id: string;
  name: string;
  /** Goes up with every change to the items. */
  version: number;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PlaylistItem {
  mediaId: string;
  name: string;
  kind: MediaKind;
  /** How long it is shown. For videos, always the length of the video. */
  durationSeconds: number;
}

export interface PlaylistResponse extends PlaylistSummary {
  items: PlaylistItem[];
}

export interface CreatePlaylistRequest {
  name: string;
}

export interface UpdatePlaylistRequest {
  name: string;
}

export interface SetPlaylistItemsRequest {
  /** The version being edited. The API refuses if someone changed it meanwhile. */
  version: number;
  items: {
    mediaId: string;
    /** For images, default 10. Ignored for videos. */
    durationSeconds?: number;
  }[];
}

/** Everything a TV needs to decide by itself what to play, also without a network. */
export interface DeviceManifest {
  /** Changes whenever anything below does. Null when nothing is assigned. */
  revision: string | null;
  /** Time zone of the schedules. */
  timezone: string;
  /** Played while no schedule applies. */
  defaultPlaylistId: string | null;
  /** Most important first: the first one that applies wins. */
  schedules: ManifestSchedule[];
  playlists: ManifestPlaylist[];
}

export interface ManifestSchedule extends ScheduleWindow {
  playlistId: string;
}

export interface ManifestPlaylist {
  id: string;
  items: ManifestItem[];
}

export interface ManifestItem {
  mediaId: string;
  kind: MediaKind;
  contentType: MediaContentType;
  sizeBytes: number;
  sha256: string;
  durationSeconds: number;
}
