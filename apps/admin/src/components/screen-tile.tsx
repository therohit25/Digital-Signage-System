import type { DeviceResponse, PlaylistItem } from '@signage/shared-types';
import { MonitorOffIcon, MonitorIcon } from 'lucide-react';
import Link from 'next/link';
import { DeviceStatusBadge, PROBLEMS, shownPlaylist } from '@/components/device-status';
import { MediaThumbnail } from '@/components/media-thumbnail';

/** One TV, drawn as a screen. `cover` is the first file of the playlist it reports to be playing. */
export function ScreenTile({
  organizationId,
  device,
  cover,
}: {
  organizationId: string;
  device: DeviceResponse;
  cover?: PlaylistItem;
}) {
  const online = device.status === 'online';
  const Icon = online ? MonitorIcon : MonitorOffIcon;
  const playlist = shownPlaylist(device);
  return (
    <Link
      href={`/organizations/${organizationId}/devices/${device.id}`}
      className="group flex flex-col gap-2.5 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="relative block overflow-hidden rounded-lg bg-black ring-4 ring-black/85 transition-shadow group-hover:ring-primary dark:ring-black">
        {online && cover ? (
          <MediaThumbnail
            organizationId={organizationId}
            mediaId={cover.mediaId}
            kind={cover.kind}
            className="w-full"
          />
        ) : (
          <span className="flex aspect-video items-center justify-center text-white/40">
            <Icon className="size-7" strokeWidth={1.5} aria-hidden="true" />
          </span>
        )}
      </span>
      <span className="flex items-start justify-between gap-2 px-0.5 pt-1 text-sm">
        <span className="min-w-0">
          <span className="block truncate font-medium">{device.name}</span>
          <span className="block truncate text-muted-foreground">{device.locationName}</span>
          {online && device.playbackProblem ? (
            <span className="block text-destructive">{PROBLEMS[device.playbackProblem]}</span>
          ) : (
            <span className="block truncate text-muted-foreground">{playlist ?? 'Nothing assigned'}</span>
          )}
        </span>
        <DeviceStatusBadge status={device.status} />
      </span>
    </Link>
  );
}
