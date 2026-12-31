'use client';

import { type ReactNode, useState } from 'react';
import { ActionForm } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import type { FormAction } from '@/lib/action-result';

interface FormDialogProps {
  /** Text of the button that opens the dialog. */
  trigger: string;
  /** Tells apart repeated buttons, such as "Edit Lobby", for screen readers. */
  triggerLabel?: string;
  primary?: boolean;
  title: string;
  description?: string;
  action: FormAction;
  submitLabel: string;
  destructive?: boolean;
  children?: ReactNode;
}

export function FormDialog({
  trigger,
  triggerLabel,
  primary,
  title,
  description,
  children,
  ...form
}: FormDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            variant={primary ? 'default' : 'outline'}
            size={primary ? 'default' : 'sm'}
            aria-label={triggerLabel}
          />
        }
      >
        {trigger}
      </DialogTrigger>
      <DialogContent className="max-h-dvh overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <ActionForm {...form} onSuccess={() => setOpen(false)}>
          {children}
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
