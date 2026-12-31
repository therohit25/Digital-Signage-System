/**
 * - `restart`: reload the player.
 * - `sync`: fetch playlists and schedules again, and download missing files.
 * - `clear_files`: delete every stored file and download them again.
 */
export type DeviceCommandType = 'restart' | 'sync' | 'clear_files';

/** `expired`: the TV did not collect it in time. */
export type DeviceCommandStatus = 'pending' | 'done' | 'failed' | 'expired';

export interface SendDeviceCommandRequest {
  type: DeviceCommandType;
}

export interface DeviceCommandResponse {
  id: string;
  type: DeviceCommandType;
  status: DeviceCommandStatus;
  requestedBy: string;
  createdAt: string;
  completedAt: string | null;
}

/** A command as the TV receives it. */
export interface DeviceCommand {
  id: string;
  type: DeviceCommandType;
}

export interface DeviceCommandResultRequest {
  ok: boolean;
}
