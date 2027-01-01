import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** Says what belongs here and what to do first. */
export function EmptyState({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-xl border border-dashed border-input px-6 py-14 text-center">
      <Icon className="mb-2 size-8 text-primary" strokeWidth={1.5} aria-hidden="true" />
      <p className="font-medium">{title}</p>
      {children && <div className="max-w-md text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}
