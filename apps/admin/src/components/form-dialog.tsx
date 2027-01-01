'use client';

import { PlusIcon } from 'lucide-react';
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

export interface FormDialogContent {
  title: string;
  description?: string;
  action: FormAction;
  submitLabel: string;
  destructive?: boolean;
  children?: ReactNode;
}

interface FormDialogProps extends FormDialogContent {
  /** Text of the button that opens the dialog. */
  trigger: string;
  /** Tells apart repeated buttons, such as "Edit Lobby", for screen readers. */
  triggerLabel?: string;
  /** The main action of the page. */
  primary?: boolean;
}

export function FormDialog({ trigger, triggerLabel, primary, ...content }: FormDialogProps) {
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
        {primary && <PlusIcon />}
        {trigger}
      </DialogTrigger>
      <FormDialogPopup {...content} onSuccess={() => setOpen(false)} />
    </Dialog>
  );
}

/** Place inside a `<Dialog>`. */
export function FormDialogPopup({
  title,
  description,
  children,
  ...form
}: FormDialogContent & { onSuccess: () => void }) {
  return (
    <DialogContent className="max-h-dvh overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
      </DialogHeader>
      <ActionForm {...form}>{children}</ActionForm>
    </DialogContent>
  );
}
