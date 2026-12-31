import type { DeviceResponse, DeviceStatus, PlaybackProblem } from '@signage/shared-types';
import type { ComponentProps } from 'react';
import { Badge } from '@/components/ui/badge';

const STATUS: Record<DeviceStatus, { label: string; variant: ComponentProps<typeof Badge>['variant'] }> = {
  online: { label: 'Online', variant: 'default' },
  connecting: { label: 'Connecting', variant: 'secondary' },
  offline: { label: 'Offline', variant: 'destructive' },
  disconnected: { label: 'Not paired', variant: 'outline' },
};

export const PROBLEMS: Record<PlaybackProblem, string> = {
  storage_full: 'Not enough storage on the TV',
  download_failed: 'Download failed, retrying',
  playback_failed: 'The TV cannot play these files',
};

export function DeviceStatusBadge({ status }: { status: DeviceStatus }) {
  return <Badge variant={STATUS[status].variant}>{STATUS[status].label}</Badge>;
}

/** What is on screen now if the TV is connected, else what it plays by default. */
export function DevicePlaylist({ device }: { device: DeviceResponse }) {
  const { status, activePlaylistName, playlistName } = device;
  return (
    <>
      <div>{(status === 'online' ? activePlaylistName : null) ?? playlistName ?? 'None'}</div>
      <div className="text-muted-foreground">{playbackText(device)}</div>
    </>
  );
}

function playbackText({ status, playlistUpToDate, playbackProblem }: DeviceResponse): string {
  // Reports from a TV that is not connected say nothing about now.
  if (playlistUpToDate === null || status !== 'online') return '';
  if (playbackProblem) return PROBLEMS[playbackProblem];
  return playlistUpToDate ? 'Up to date' : 'Updating';
}
