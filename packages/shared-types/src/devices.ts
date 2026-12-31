/**
 * - `connecting`: paired, but the TV has not used its credentials yet.
 * - `disconnected`: credentials revoked. The TV must be paired again.
 */
export type DeviceStatus = 'connecting' | 'online' | 'offline' | 'disconnected';

export interface DeviceResponse {
  id: string;
  name: string;
  locationId: string;
  locationName: string;
  status: DeviceStatus;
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
}

export interface DeviceHeartbeatResponse {
  device: DeviceIdentity;
  /** True when the TV should replace its token through `/device/credentials/rotate`. */
  rotateCredentials: boolean;
}

export interface DeviceCredentialsResponse {
  /** The old token works until this one is first used. */
  token: string;
}
