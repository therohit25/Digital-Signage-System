import type { AuditAction, AuditLogResponse } from '@signage/shared-types';
import { LocalTime } from '@/components/local-time';
import { PageHeader } from '@/components/page-header';
import { Pagination } from '@/components/pagination';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { pageNumber } from '@/lib/pagination';
import { getSessionApi, orNotFound, requireUser } from '@/lib/session';

export const metadata = { title: 'Activity' };

const ACTION_LABELS: Record<AuditAction, string> = {
  'auth.login': 'Signed in',
  'auth.login_failed': 'Failed sign-in attempt',
  'auth.logout': 'Signed out',
  'auth.password_changed': 'Changed password',
  'organization.created': 'Created organization',
  'organization.updated': 'Updated organization',
  'location.created': 'Created location',
  'location.updated': 'Updated location',
  'location.deleted': 'Deleted location',
  'device.paired': 'Paired device',
  'device.updated': 'Updated device',
  'device.command_sent': 'Sent command to device',
  'device.disconnected': 'Disconnected device',
  'device.removed': 'Removed device',
  'device_group.created': 'Created group',
  'device_group.updated': 'Updated group',
  'device_group.deleted': 'Deleted group',
  'media.uploaded': 'Uploaded media',
  'media.updated': 'Renamed media',
  'media.deleted': 'Deleted media',
  'playlist.created': 'Created playlist',
  'playlist.updated': 'Updated playlist',
  'playlist.deleted': 'Deleted playlist',
  'schedule.created': 'Created schedule',
  'schedule.updated': 'Updated schedule',
  'schedule.deleted': 'Deleted schedule',
  'user.created': 'Added user',
  'user.updated': 'Updated user',
  'user.password_reset': 'Reset password',
};

export default async function ActivityPage({
  params,
  searchParams,
}: PageProps<'/organizations/[organizationId]/activity'>) {
  await requireUser();
  const { organizationId } = await params;
  const page = pageNumber((await searchParams).page);
  const logs = await orNotFound((await getSessionApi()).auditLogs.list(organizationId, { page }));

  return (
    <>
      <PageHeader title="Activity" description="Who changed what, newest first." />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Time</TableHead>
            <TableHead>Account</TableHead>
            <TableHead>Action</TableHead>
            <TableHead>Details</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {logs.items.map((log) => (
            <TableRow key={log.id}>
              <TableCell>
                <LocalTime value={log.createdAt} />
              </TableCell>
              <TableCell>{log.actorEmail}</TableCell>
              <TableCell>{ACTION_LABELS[log.action]}</TableCell>
              <TableCell className="whitespace-normal">{describe(log)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Pagination {...logs} />
    </>
  );
}

function describe({ action, targetName, changes }: AuditLogResponse): string {
  if (action.startsWith('auth.')) return '';
  const changed = Object.entries(changes ?? {}).map(([field, value]) => `${field}: ${String(value)}`);
  return [targetName, ...changed].join(', ');
}
