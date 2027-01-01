import type { ReactNode } from 'react';
import { Brand } from '@/components/brand';

/** Pages outside the dashboard. The coloured half shows a wall of screens. */
export function CenteredCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-cols-2 lg:grid-rows-1">
      <div className="relative flex flex-col overflow-hidden bg-brand p-6 text-brand-foreground lg:p-10">
        <Brand />
        <div className="my-auto hidden grid-cols-3 gap-4 lg:grid" aria-hidden="true">
          {WALL.map((style, index) => (
            <span key={index} className={`rounded-lg ${style}`} />
          ))}
        </div>
        <p className="hidden max-w-sm text-lg text-balance lg:block">
          Images and videos on every screen you run, from one place.
        </p>
      </div>
      <main className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {description && <p className="mt-1 text-muted-foreground">{description}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </main>
    </div>
  );
}

const WALL = [
  'aspect-video bg-white/10',
  'col-span-2 row-span-2 bg-white/90',
  'aspect-video bg-white/25',
  'col-span-2 row-span-2 bg-white/15',
  'aspect-video bg-white/60',
  'aspect-video bg-white/10',
];
