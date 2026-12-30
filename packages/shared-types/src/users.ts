/** Roles held within one organization. */
export type OrganizationRole = 'org_admin' | 'viewer';

/** `super_admin` belongs to no organization and manages all of them. */
export type UserRole = 'super_admin' | OrganizationRole;

export interface UserResponse {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  /** Null only for super admins. */
  organizationId: string | null;
  active: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUserRequest {
  email: string;
  name: string;
  role: OrganizationRole;
  /** The user must replace it at first sign-in. */
  temporaryPassword: string;
}

export interface UpdateUserRequest {
  name?: string;
  role?: OrganizationRole;
  active?: boolean;
}

export interface ResetPasswordRequest {
  temporaryPassword: string;
}
