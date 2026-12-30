import type { UserRole } from './users.js';

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  /** Null only for super admins. */
  organizationId: string | null;
  /** While true, the API accepts only `/auth` requests. */
  mustChangePassword: boolean;
}

export interface LoginResponse {
  /** Send as `Authorization: Bearer <token>`. */
  token: string;
  expiresAt: string;
  user: AuthenticatedUser;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}
