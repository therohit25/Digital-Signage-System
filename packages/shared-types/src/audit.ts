export type AuditAction =
  | 'auth.login'
  | 'auth.login_failed'
  | 'auth.logout'
  | 'auth.password_changed'
  | 'organization.created'
  | 'organization.updated'
  | 'location.created'
  | 'location.updated'
  | 'location.deleted'
  | 'device.paired'
  | 'device.updated'
  | 'device.command_sent'
  | 'device.disconnected'
  | 'device.removed'
  | 'device_group.created'
  | 'device_group.updated'
  | 'device_group.deleted'
  | 'media.uploaded'
  | 'media.updated'
  | 'media.deleted'
  | 'playlist.created'
  | 'playlist.updated'
  | 'playlist.deleted'
  | 'schedule.created'
  | 'schedule.updated'
  | 'schedule.deleted'
  | 'user.created'
  | 'user.updated'
  | 'user.password_reset';

export interface AuditLogResponse {
  id: string;
  action: AuditAction;
  actorEmail: string;
  /** What was acted on, as it was called at the time. */
  targetName: string;
  /** New values of the changed fields. Never contains passwords. */
  changes: Record<string, unknown> | null;
  createdAt: string;
}
