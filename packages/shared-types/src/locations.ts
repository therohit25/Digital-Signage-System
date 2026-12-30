export interface LocationResponse {
  id: string;
  organizationId: string;
  name: string;
  address: string;
  /** IANA name, for example `Asia/Kolkata`. Schedules are evaluated in it. */
  timezone: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLocationRequest {
  name: string;
  address?: string;
  timezone: string;
}

export type UpdateLocationRequest = Partial<CreateLocationRequest>;
