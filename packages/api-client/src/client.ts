import type {
  ApiErrorResponse,
  AuditLogResponse,
  AuthenticatedUser,
  ChangePasswordRequest,
  CreateDeviceGroupRequest,
  CreateLocationRequest,
  CreateMediaRequest,
  CreateMediaResponse,
  CreateOrganizationRequest,
  CreatePlaylistRequest,
  CreateUserRequest,
  DeviceCommandResponse,
  DeviceCommandResultRequest,
  DeviceCredentialsResponse,
  DeviceGroupResponse,
  DeviceHeartbeatRequest,
  DeviceHeartbeatResponse,
  DeviceManifest,
  DevicePairingResponse,
  DevicePairingStatusRequest,
  DevicePairingStatusResponse,
  DeviceResponse,
  DeviceUptime,
  LivenessResponse,
  LocationResponse,
  LoginRequest,
  LoginResponse,
  MediaResponse,
  MediaUrlResponse,
  MonitoringSummary,
  OnlinePeriod,
  OrganizationResponse,
  Page,
  PageQuery,
  PairDeviceRequest,
  PlaylistResponse,
  PlaylistSummary,
  ReadinessResponse,
  RepairDeviceRequest,
  ResetPasswordRequest,
  SaveScheduleRequest,
  ScheduleResponse,
  SendDeviceCommandRequest,
  SetPlaylistItemsRequest,
  UpdateDeviceGroupRequest,
  UpdateDeviceRequest,
  UpdateLocationRequest,
  UpdateMediaRequest,
  UpdateOrganizationRequest,
  UpdatePlaylistRequest,
  UpdateUserRequest,
  UserResponse,
} from '@signage/shared-types';

export interface ApiClientOptions {
  /** API root including the version prefix, for example `http://localhost:4000/api/v1`. */
  baseUrl: string;
  /** Session token, sent with every request. */
  token?: string;
  timeoutMs?: number;
  /** Replaces the global `fetch`, mainly for tests. */
  fetch?: typeof fetch;
}

export interface ApiClient {
  health: {
    live(): Promise<LivenessResponse>;
    /** Resolves for both 200 and 503; check `status` in the result. */
    ready(): Promise<ReadinessResponse>;
  };
  auth: {
    login(body: LoginRequest): Promise<LoginResponse>;
    me(): Promise<AuthenticatedUser>;
    logout(): Promise<void>;
    changePassword(body: ChangePasswordRequest): Promise<void>;
  };
  organizations: {
    list(query?: PageQuery): Promise<Page<OrganizationResponse>>;
    get(organizationId: string): Promise<OrganizationResponse>;
    create(body: CreateOrganizationRequest): Promise<OrganizationResponse>;
    update(organizationId: string, body: UpdateOrganizationRequest): Promise<OrganizationResponse>;
  };
  locations: {
    list(organizationId: string, query?: PageQuery): Promise<Page<LocationResponse>>;
    get(organizationId: string, locationId: string): Promise<LocationResponse>;
    create(organizationId: string, body: CreateLocationRequest): Promise<LocationResponse>;
    update(
      organizationId: string,
      locationId: string,
      body: UpdateLocationRequest,
    ): Promise<LocationResponse>;
    delete(organizationId: string, locationId: string): Promise<void>;
  };
  users: {
    list(organizationId: string, query?: PageQuery): Promise<Page<UserResponse>>;
    create(organizationId: string, body: CreateUserRequest): Promise<UserResponse>;
    update(organizationId: string, userId: string, body: UpdateUserRequest): Promise<UserResponse>;
    resetPassword(organizationId: string, userId: string, body: ResetPasswordRequest): Promise<void>;
  };
  media: {
    list(organizationId: string, query?: PageQuery): Promise<Page<MediaResponse>>;
    create(organizationId: string, body: CreateMediaRequest): Promise<CreateMediaResponse>;
    complete(organizationId: string, mediaId: string): Promise<MediaResponse>;
    previewUrl(organizationId: string, mediaId: string): Promise<MediaUrlResponse>;
    update(organizationId: string, mediaId: string, body: UpdateMediaRequest): Promise<MediaResponse>;
    delete(organizationId: string, mediaId: string): Promise<void>;
  };
  playlists: {
    list(organizationId: string, query?: PageQuery): Promise<Page<PlaylistSummary>>;
    get(organizationId: string, playlistId: string): Promise<PlaylistResponse>;
    create(organizationId: string, body: CreatePlaylistRequest): Promise<PlaylistResponse>;
    update(
      organizationId: string,
      playlistId: string,
      body: UpdatePlaylistRequest,
    ): Promise<PlaylistResponse>;
    setItems(
      organizationId: string,
      playlistId: string,
      body: SetPlaylistItemsRequest,
    ): Promise<PlaylistResponse>;
    delete(organizationId: string, playlistId: string): Promise<void>;
  };
  deviceGroups: {
    list(organizationId: string, query?: PageQuery): Promise<Page<DeviceGroupResponse>>;
    create(organizationId: string, body: CreateDeviceGroupRequest): Promise<DeviceGroupResponse>;
    update(
      organizationId: string,
      groupId: string,
      body: UpdateDeviceGroupRequest,
    ): Promise<DeviceGroupResponse>;
    delete(organizationId: string, groupId: string): Promise<void>;
  };
  schedules: {
    list(organizationId: string, query?: PageQuery): Promise<Page<ScheduleResponse>>;
    create(organizationId: string, body: SaveScheduleRequest): Promise<ScheduleResponse>;
    /** Replaces every field. */
    update(
      organizationId: string,
      scheduleId: string,
      body: SaveScheduleRequest,
    ): Promise<ScheduleResponse>;
    delete(organizationId: string, scheduleId: string): Promise<void>;
  };
  devices: {
    list(organizationId: string, query?: PageQuery): Promise<Page<DeviceResponse>>;
    get(organizationId: string, deviceId: string): Promise<DeviceResponse>;
    pair(organizationId: string, body: PairDeviceRequest): Promise<DeviceResponse>;
    repair(organizationId: string, deviceId: string, body: RepairDeviceRequest): Promise<DeviceResponse>;
    update(organizationId: string, deviceId: string, body: UpdateDeviceRequest): Promise<DeviceResponse>;
    disconnect(organizationId: string, deviceId: string): Promise<void>;
    remove(organizationId: string, deviceId: string): Promise<void>;
    commands(
      organizationId: string,
      deviceId: string,
      query?: PageQuery,
    ): Promise<Page<DeviceCommandResponse>>;
    sendCommand(
      organizationId: string,
      deviceId: string,
      body: SendDeviceCommandRequest,
    ): Promise<DeviceCommandResponse>;
    /** Newest first. */
    history(organizationId: string, deviceId: string, query?: PageQuery): Promise<Page<OnlinePeriod>>;
    uptime(organizationId: string, deviceId: string): Promise<DeviceUptime>;
  };
  monitoring: {
    summary(organizationId: string): Promise<MonitoringSummary>;
    /** Devices that are offline or cannot play. */
    attention(organizationId: string, query?: PageQuery): Promise<Page<DeviceResponse>>;
  };
  /** Called by a TV that has no credentials yet. */
  devicePairings: {
    create(): Promise<DevicePairingResponse>;
    status(body: DevicePairingStatusRequest): Promise<DevicePairingStatusResponse>;
  };
  /** Called by a paired TV, with its own token. */
  device: {
    heartbeat(body: DeviceHeartbeatRequest): Promise<DeviceHeartbeatResponse>;
    rotateCredentials(): Promise<DeviceCredentialsResponse>;
    manifest(): Promise<DeviceManifest>;
    mediaUrl(mediaId: string): Promise<MediaUrlResponse>;
    completeCommand(commandId: string, body: DeviceCommandResultRequest): Promise<void>;
  };
  auditLogs: {
    list(organizationId: string, query?: PageQuery): Promise<Page<AuditLogResponse>>;
  };
}

export class ApiError extends Error {
  override readonly name = 'ApiError';

  constructor(
    message: string,
    /** HTTP status, or 0 when no response arrived. */
    readonly status: number,
    readonly body?: Partial<ApiErrorResponse>,
  ) {
    super(message);
  }
}

const DEFAULT_TIMEOUT_MS = 10_000;

export function createApiClient(options: ApiClientOptions): ApiClient {
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  async function send<T>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    { body: requestBody, acceptedStatuses = [] }: { body?: object; acceptedStatuses?: number[] } = {},
  ): Promise<T> {
    // AbortController rather than AbortSignal.timeout, which older TV browsers lack.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await (options.fetch ?? fetch)(`${baseUrl}${path}`, {
        method,
        headers: {
          Accept: 'application/json',
          ...(requestBody && { 'Content-Type': 'application/json' }),
          ...(options.token && { Authorization: `Bearer ${options.token}` }),
        },
        ...(requestBody && { body: JSON.stringify(requestBody) }),
        cache: 'no-store',
        signal: controller.signal,
      });
      if (response.status === 204) return undefined as T;
      const body = await parseJson(response);

      if (response.ok || acceptedStatuses.includes(response.status)) {
        if (body === undefined) {
          throw new ApiError('The API returned a response that is not JSON', response.status);
        }
        return body as T;
      }

      const error = body as Partial<ApiErrorResponse> | undefined;
      throw new ApiError(
        error?.message ?? `Request failed with status ${response.status}`,
        response.status,
        error,
      );
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        controller.signal.aborted
          ? `The API did not respond within ${timeoutMs} ms`
          : 'The API could not be reached',
        0,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    health: {
      live: () => send('GET', '/health/live'),
      ready: () => send('GET', '/health/ready', { acceptedStatuses: [503] }),
    },
    auth: {
      login: (body) => send('POST', '/auth/login', { body }),
      me: () => send('GET', '/auth/me'),
      logout: () => send('POST', '/auth/logout'),
      changePassword: (body) => send('POST', '/auth/change-password', { body }),
    },
    organizations: {
      list: (query) => send('GET', `/organizations${queryString(query)}`),
      get: (id) => send('GET', organizationPath(id)),
      create: (body) => send('POST', '/organizations', { body }),
      update: (id, body) => send('PATCH', organizationPath(id), { body }),
    },
    locations: {
      list: (id, query) => send('GET', `${organizationPath(id, 'locations')}${queryString(query)}`),
      get: (id, locationId) => send('GET', organizationPath(id, 'locations', locationId)),
      create: (id, body) => send('POST', organizationPath(id, 'locations'), { body }),
      update: (id, locationId, body) =>
        send('PATCH', organizationPath(id, 'locations', locationId), { body }),
      delete: (id, locationId) => send('DELETE', organizationPath(id, 'locations', locationId)),
    },
    users: {
      list: (id, query) => send('GET', `${organizationPath(id, 'users')}${queryString(query)}`),
      create: (id, body) => send('POST', organizationPath(id, 'users'), { body }),
      update: (id, userId, body) => send('PATCH', organizationPath(id, 'users', userId), { body }),
      resetPassword: (id, userId, body) =>
        send('POST', organizationPath(id, 'users', userId, 'reset-password'), { body }),
    },
    media: {
      list: (id, query) => send('GET', `${organizationPath(id, 'media')}${queryString(query)}`),
      create: (id, body) => send('POST', organizationPath(id, 'media'), { body }),
      complete: (id, mediaId) => send('POST', organizationPath(id, 'media', mediaId, 'complete')),
      previewUrl: (id, mediaId) => send('GET', organizationPath(id, 'media', mediaId, 'preview-url')),
      update: (id, mediaId, body) => send('PATCH', organizationPath(id, 'media', mediaId), { body }),
      delete: (id, mediaId) => send('DELETE', organizationPath(id, 'media', mediaId)),
    },
    playlists: {
      list: (id, query) => send('GET', `${organizationPath(id, 'playlists')}${queryString(query)}`),
      get: (id, playlistId) => send('GET', organizationPath(id, 'playlists', playlistId)),
      create: (id, body) => send('POST', organizationPath(id, 'playlists'), { body }),
      update: (id, playlistId, body) =>
        send('PATCH', organizationPath(id, 'playlists', playlistId), { body }),
      setItems: (id, playlistId, body) =>
        send('PUT', organizationPath(id, 'playlists', playlistId, 'items'), { body }),
      delete: (id, playlistId) => send('DELETE', organizationPath(id, 'playlists', playlistId)),
    },
    deviceGroups: {
      list: (id, query) => send('GET', `${organizationPath(id, 'device-groups')}${queryString(query)}`),
      create: (id, body) => send('POST', organizationPath(id, 'device-groups'), { body }),
      update: (id, groupId, body) =>
        send('PATCH', organizationPath(id, 'device-groups', groupId), { body }),
      delete: (id, groupId) => send('DELETE', organizationPath(id, 'device-groups', groupId)),
    },
    schedules: {
      list: (id, query) => send('GET', `${organizationPath(id, 'schedules')}${queryString(query)}`),
      create: (id, body) => send('POST', organizationPath(id, 'schedules'), { body }),
      update: (id, scheduleId, body) =>
        send('PUT', organizationPath(id, 'schedules', scheduleId), { body }),
      delete: (id, scheduleId) => send('DELETE', organizationPath(id, 'schedules', scheduleId)),
    },
    devices: {
      list: (id, query) => send('GET', `${organizationPath(id, 'devices')}${queryString(query)}`),
      get: (id, deviceId) => send('GET', organizationPath(id, 'devices', deviceId)),
      pair: (id, body) => send('POST', organizationPath(id, 'devices'), { body }),
      repair: (id, deviceId, body) =>
        send('POST', organizationPath(id, 'devices', deviceId, 'pair'), { body }),
      update: (id, deviceId, body) =>
        send('PATCH', organizationPath(id, 'devices', deviceId), { body }),
      disconnect: (id, deviceId) =>
        send('POST', organizationPath(id, 'devices', deviceId, 'disconnect')),
      remove: (id, deviceId) => send('DELETE', organizationPath(id, 'devices', deviceId)),
      commands: (id, deviceId, query) =>
        send('GET', `${organizationPath(id, 'devices', deviceId, 'commands')}${queryString(query)}`),
      sendCommand: (id, deviceId, body) =>
        send('POST', organizationPath(id, 'devices', deviceId, 'commands'), { body }),
      history: (id, deviceId, query) =>
        send('GET', `${organizationPath(id, 'devices', deviceId, 'history')}${queryString(query)}`),
      uptime: (id, deviceId) => send('GET', organizationPath(id, 'devices', deviceId, 'uptime')),
    },
    monitoring: {
      summary: (id) => send('GET', organizationPath(id, 'monitoring', 'summary')),
      attention: (id, query) =>
        send('GET', `${organizationPath(id, 'monitoring', 'attention')}${queryString(query)}`),
    },
    devicePairings: {
      create: () => send('POST', '/device-pairings'),
      status: (body) => send('POST', '/device-pairings/status', { body }),
    },
    device: {
      heartbeat: (body) => send('POST', '/device/heartbeat', { body }),
      rotateCredentials: () => send('POST', '/device/credentials/rotate'),
      manifest: () => send('GET', '/device/manifest'),
      mediaUrl: (mediaId) => send('GET', `/device/media/${encodeURIComponent(mediaId)}/url`),
      completeCommand: (commandId, body) =>
        send('POST', `/device/commands/${encodeURIComponent(commandId)}/result`, { body }),
    },
    auditLogs: {
      list: (id, query) => send('GET', `${organizationPath(id, 'audit-logs')}${queryString(query)}`),
    },
  };
}

/** Encodes each part, so an ID can never change which endpoint is called. */
function organizationPath(...parts: string[]): string {
  return `/organizations/${parts.map(encodeURIComponent).join('/')}`;
}

function queryString({ page, limit }: PageQuery = {}): string {
  const parts = [page && `page=${page}`, limit && `limit=${limit}`].filter(Boolean);
  return parts.length > 0 ? `?${parts.join('&')}` : '';
}

/** Undefined when the body is not a JSON object, such as a proxy's HTML error page. */
async function parseJson(response: Response): Promise<object | undefined> {
  const text = await response.text();
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null ? value : undefined;
  } catch {
    return undefined;
  }
}
