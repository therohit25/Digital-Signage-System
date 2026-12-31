/** Use inside a `<dl>`. */
export function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex flex-col-reverse gap-1 rounded-xl border p-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-semibold">{value}</dd>
    </div>
  );
}
