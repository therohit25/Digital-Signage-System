import { cn } from '@/lib/utils';

const TONES = { plain: '', good: 'text-success', bad: 'text-destructive', warning: 'text-warning' };

/** Use inside a `<dl>`. */
export function Stat({
  label,
  value,
  tone = 'plain',
}: {
  label: string;
  value: string | number;
  tone?: keyof typeof TONES;
}) {
  return (
    <div className="flex flex-col-reverse justify-end gap-0.5 bg-card p-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={cn('text-3xl font-semibold tracking-tight tabular-nums', TONES[tone])}>{value}</dd>
    </div>
  );
}
