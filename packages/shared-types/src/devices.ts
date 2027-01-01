import type { DeviceCommand } from './commands.js';

/**
 * - `connecting`: paired, but the TV has not used its credentials yet.
 * - `disconnected`: credentials revoked. The TV must be paired again.
 */
export type DeviceStatus = 'connecting' | 'online' | 'offline' | 'disconnected';

/** Why a TV cannot play its playlist as intended. */
export type PlaybackProblem = 'storage_full' | 'download_failed' | 'playback_failed';

export interface DeviceResponse {
  id: string;
  name: string;
  locationId: string;
  locationName: string;
  status: DeviceStatus;
  groupId: string | null;
  groupName: string | null;
  /** The device's own playlist, which replaces that of its group. */
  playlistId: string | null;
  /** What it plays while no schedule applies: its own playlist or that of its group. */
  playlistName: string | null;
  /** What the TV last reported to be playing. */
  activePlaylistId: string | null;
  activePlaylistName: string | null;
  /** Whether the TV has the current playlists and schedules. Null when it has none. */
  playlistUpToDate: boolean | null;
  playbackProblem: PlaybackProblem | null;
  lastSeenAt: string | null;
  playerVersion: string | null;
  /** The browser's user agent, which tells TV platforms apart. */
  userAgent: string | null;
  /** For example `1920x1080`. */
  screenSize: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PairDeviceRequest {
  /** Shown on the TV. Case, spaces and dashes are ignored. */
  code: string;
  name: string;
  locationId: string;
}

/** Connects a TV to an existing device, for example after replacing the hardware. */
export interface RepairDeviceRequest {
  code: string;
}

export interface UpdateDeviceRequest {
  name?: string;
  locationId?: string;
  /** Null takes it out of its group. */
  groupId?: string | null;
  /** Null removes its own playlist, so that it follows its group. */
  playlistId?: string | null;
}

/** Answer to a TV asking to be paired. */
export interface DevicePairingResponse {
  /** For people to read and type. */
  code: string;
  /** Known only to the TV, which exchanges it for credentials. Never display it. */
  secret: string;
  expiresAt: string;
}

export interface DevicePairingStatusRequest {
  secret: string;
}

export type DevicePairingStatusResponse =
  | { status: 'pending' }
  | { status: 'paired'; token: string; device: DeviceIdentity };

/** What a TV knows about itself. */
export interface DeviceIdentity {
  id: string;
  name: string;
  locationName: string;
}

export interface DeviceHeartbeatRequest {
  playerVersion: string;
  screenSize: string;
  /** Revision of the manifest in use. */
  playlistRevision?: string | null;
  /** The playlist on screen. */
  activePlaylistId?: string | null;
  playbackProblem?: PlaybackProblem | null;
}

export interface DeviceHeartbeatResponse {
  device: DeviceIdentity;
  /** True when the TV should replace its token through `/device/credentials/rotate`. */
  rotateCredentials: boolean;
  /** When this differs from what the TV has, it should fetch its manifest. */
  playlistRevision: string | null;
  commands: DeviceCommand[];
  /** Lets TVs with a wrong clock follow their schedules. */
  serverTime: string;
}

export interface DeviceCredentialsResponse {
  /** The old token works until this one is first used. */
  token: string;
}
