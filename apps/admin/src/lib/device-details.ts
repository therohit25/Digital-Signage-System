import type { DeviceResponse } from '@signage/shared-types';

/** Order matters: Tizen and webOS browsers also claim to be Linux. */
const PLATFORMS: [RegExp, string][] = [
  [/Tizen/i, 'Samsung Tizen'],
  [/Web0S|webOS/i, 'LG webOS'],
  [/Android/i, 'Android'],
  [/Windows/i, 'Windows'],
  [/Macintosh/i, 'macOS'],
  [/CrOS/i, 'ChromeOS'],
  [/Linux/i, 'Linux'],
];

export function deviceDetails({ userAgent, screenSize, playerVersion }: DeviceResponse): string {
  const platform = PLATFORMS.find(([pattern]) => pattern.test(userAgent ?? ''))?.[1];
  return [platform, screenSize, playerVersion && `player ${playerVersion}`].filter(Boolean).join(', ');
}
