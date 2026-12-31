export interface DeviceGroupResponse {
  id: string;
  name: string;
  /** Played by every device in the group that has no playlist of its own. */
  playlistId: string | null;
  playlistName: string | null;
  deviceCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDeviceGroupRequest {
  name: string;
  playlistId?: string | null;
  /** The complete list of members. Devices in another group are moved. */
  deviceIds?: string[];
}

export type UpdateDeviceGroupRequest = Partial<CreateDeviceGroupRequest>;
