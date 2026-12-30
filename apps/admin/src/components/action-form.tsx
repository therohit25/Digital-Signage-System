'use client';

import { type FormEvent, type ReactNode, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import type { ActionResult, FormAction } from '@/lib/action-result';

interface ActionFormProps {
  action: FormAction;
  submitLabel: string;
  destructive?: boolean;
  onSuccess?: () => void;
  children?: ReactNode;
}

export function ActionForm({ action, submitLabel, destructive, onSuccess, children }: ActionFormProps) {
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  // Not <form action>, which would clear every field when the API rejects one.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => {
      const next = await action(form);
      setResult(next);
      if (next?.ok) onSuccess?.();
    });
  }

  return (
    // "post" keeps values out of the URL if the form is sent before scripts load.
    <form method="post" onSubmit={submit} className="flex flex-col gap-4">
      {children}
      {result && !result.ok && (
        <div role="alert" className="text-sm text-destructive">
          <p>{result.message}</p>
          {result.details && (
            <ul className="list-disc pl-5">
              {result.details.map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <Button type="submit" disabled={pending} variant={destructive ? 'destructive' : 'default'}>
        {pending ? 'Please wait…' : submitLabel}
      </Button>
    </form>
  );
}
