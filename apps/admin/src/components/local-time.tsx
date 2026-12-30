'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/** Shows a time in the viewer's own time zone, which only the browser knows. */
export function LocalTime({ value }: { value: string }) {
  const text = useSyncExternalStore(
    subscribe,
    () => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }),
    () => `${value.slice(0, 16).replace('T', ' ')} UTC`,
  );
  return <time dateTime={value}>{text}</time>;
}
