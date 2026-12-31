/** Free space in bytes, or null when the browser does not say. */
export async function freeSpace(): Promise<number | null> {
  const estimate = await navigator.storage?.estimate?.();
  if (estimate?.quota === undefined || estimate.usage === undefined) return null;
  return estimate.quota - estimate.usage;
}

/** Asks the browser not to clear our storage when space runs low. It may refuse. */
export function requestPersistentStorage(): void {
  void navigator.storage?.persist?.().catch(() => {});
}

/** Needs HTTPS or localhost. Without it, the TV needs a network to start the player. */
export function installOfflineStart(): void {
  if (!import.meta.env.PROD || !navigator.serviceWorker) return;
  navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
    console.error('The player cannot be stored for offline starts:', error);
  });
}

/** Whether the player would load again: from the stored copy, or else from the network. */
export async function canRestart(): Promise<boolean> {
  if (navigator.serviceWorker?.controller) return true;
  try {
    return (await fetch(window.location.href, { cache: 'no-store' })).ok;
  } catch {
    return false;
  }
}

/** Browsers allow full screen only in response to a click or key. */
export function enableFullScreenOnInput(): void {
  const enter = () => {
    const page = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    if (document.fullscreenElement) return;
    if (page.requestFullscreen) void page.requestFullscreen().catch(() => {});
    else page.webkitRequestFullscreen?.();
  };
  document.addEventListener('click', enter);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') enter();
  });
}
