import { ArrowRightIcon, CheckIcon } from 'lucide-react';
import Link from 'next/link';

export interface SetupState {
  location: boolean;
  media: boolean;
  playlist: boolean;
  device: boolean;
  assigned: boolean;
}

/** The steps from an empty organization to the first picture on a TV. */
export function SetupSteps({ base, done }: { base: string; done: SetupState }) {
  const steps = [
    { done: done.location, href: 'locations', title: 'Add a location', text: 'The shop or office where the TVs are.' },
    { done: done.media, href: 'media', title: 'Upload media', text: 'The images and videos to show.' },
    { done: done.playlist, href: 'playlists', title: 'Build a playlist', text: 'Put the files in order.' },
    { done: done.device, href: 'devices', title: 'Pair a TV', text: 'Open the player on it and enter its code.' },
    { done: done.assigned, href: 'devices', title: 'Choose what it plays', text: 'Give the TV, or its group, a playlist.' },
  ];
  const next = steps.findIndex((step) => !step.done);
  return (
    <section aria-labelledby="setup" className="rounded-xl border bg-card p-5">
      <h2 id="setup" className="font-semibold">
        Get your first TV playing
      </h2>
      <ol className="mt-4 grid gap-x-6 gap-y-1 sm:grid-cols-2 xl:grid-cols-5">
        {steps.map((step, index) => (
          <li key={step.title}>
            <Link
              href={`${base}/${step.href}`}
              className="group flex h-full gap-3 rounded-lg py-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span
                className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border ${
                  step.done
                    ? 'border-success bg-success text-card'
                    : index === next
                      ? 'border-2 border-primary'
                      : 'border-input'
                }`}
              >
                {step.done && <CheckIcon className="size-3.5" strokeWidth={3} aria-hidden="true" />}
              </span>
              <span className="text-sm">
                <span className="font-medium group-hover:underline">{step.title}</span>
                <span className="sr-only">{step.done ? ' (done)' : ''}</span>
                <span className="block text-muted-foreground">{step.text}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

const FLOW = [
  { name: 'Media', text: 'Your images and videos' },
  { name: 'Playlist', text: 'Files in order, on repeat' },
  { name: 'Group or device', text: 'Which TVs play it' },
  { name: 'TV', text: 'Downloads and plays it' },
];

const RULES = [
  { name: 'A schedule that is running now', text: 'If several are, the highest priority wins.' },
  { name: 'The playlist chosen for that device', text: 'Used when no schedule is running.' },
  { name: 'The playlist of its group', text: 'Used when the device has none of its own.' },
];

/** Explains how everything in the menu works together. */
export function ContentFlow() {
  return (
    <details className="group rounded-xl border bg-card">
      <summary className="cursor-pointer rounded-xl p-5 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        How content reaches a TV
      </summary>
      <div className="flex flex-col gap-7 border-t p-5">
        <div>
          <h3 className="text-sm font-medium">The path</h3>
          <ol className="mt-3 grid gap-3 sm:grid-cols-4">
            {FLOW.map(({ name, text }, index) => (
              <li key={name} className="flex items-start gap-2 text-sm">
                {index > 0 && (
                  <ArrowRightIcon
                    className="mt-0.5 size-4 shrink-0 text-primary max-sm:rotate-90"
                    aria-hidden="true"
                  />
                )}
                <span>
                  <span className="font-medium">{name}</span>
                  <span className="block text-muted-foreground">{text}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div>
          <h3 className="text-sm font-medium">What a TV plays: the first of these that applies</h3>
          <ol className="mt-3 flex list-decimal flex-col gap-2 pl-5 text-sm marker:font-medium marker:text-primary">
            {RULES.map(({ name, text }) => (
              <li key={name}>
                <span className="font-medium">{name}.</span>{' '}
                <span className="text-muted-foreground">{text}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </details>
  );
}
