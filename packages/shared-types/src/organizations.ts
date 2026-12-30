export type OrganizationStatus = 'active' | 'suspended';

export interface OrganizationResponse {
  id: string;
  name: string;
  /** Users of a suspended organization cannot sign in. */
  status: OrganizationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreateOrganizationRequest {
  name: string;
}

export interface UpdateOrganizationRequest {
  name?: string;
  status?: OrganizationStatus;
}
