import type { DeviceResponse, DeviceStatus, PlaybackProblem } from '@signage/shared-types';
import type { ComponentProps } from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const STATUS: Record<DeviceStatus, { label: string; variant: ComponentProps<typeof Badge>['variant'] }> = {
  online: { label: 'Online', variant: 'success' },
  connecting: { label: 'Connecting', variant: 'warning' },
  offline: { label: 'Offline', variant: 'destructive' },
  disconnected: { label: 'Not paired', variant: 'outline' },
};

export const PROBLEMS: Record<PlaybackProblem, string> = {
  storage_full: 'Not enough storage on the TV',
  download_failed: 'Download failed, retrying',
  playback_failed: 'The TV cannot play these files',
};

export function DeviceStatusBadge({ status }: { status: DeviceStatus }) {
  return (
    <Badge variant={STATUS[status].variant}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {STATUS[status].label}
    </Badge>
  );
}

/** What is on screen now if the TV is connected, else what it plays by default, and why. */
export function DevicePlaylist({ device }: { device: DeviceResponse }) {
  const name = shownPlaylist(device);
  const { text, problem } = playbackText(device);
  return (
    <>
      <div className={cn(!name && 'text-muted-foreground')}>{name ?? 'Nothing assigned'}</div>
      {name && <div className="text-muted-foreground">{playlistSource(device)}</div>}
      {text && <div className={problem ? 'text-destructive' : 'text-muted-foreground'}>{text}</div>}
    </>
  );
}

export const shownPlaylist = ({ status, activePlaylistName, playlistName }: DeviceResponse) =>
  (status === 'online' ? activePlaylistName : null) ?? playlistName;

/** Which assignment the shown playlist comes from. */
function playlistSource(device: DeviceResponse): string {
  const { playlistId, playlistName, playlistUpToDate, groupName } = device;
  const shown = shownPlaylist(device);
  if (shown !== playlistName) return playlistUpToDate ? 'From a schedule' : '';
  return playlistId ? 'Chosen for this device' : `From group ${groupName ?? ''}`;
}

function playbackText({ status, playlistUpToDate, playbackProblem }: DeviceResponse) {
  // Reports from a TV that is not connected say nothing about now.
  if (playlistUpToDate === null || status !== 'online') return { text: '', problem: false };
  if (playbackProblem) return { text: PROBLEMS[playbackProblem], problem: true };
  return { text: playlistUpToDate ? '' : 'Updating…', problem: false };
}
