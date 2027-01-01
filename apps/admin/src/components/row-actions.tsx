'use client';

import { EllipsisIcon } from 'lucide-react';
import { useState } from 'react';
import { type FormDialogContent, FormDialogPopup } from '@/components/form-dialog';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/menu';

export type RowAction = FormDialogContent & { label: string };

/** A menu of everything that can be done with one item. Each choice opens a dialog. */
export function RowActions({ name, actions }: { name: string; actions: (RowAction | false)[] }) {
  // The action stays set while its dialog fades out.
  const [current, setCurrent] = useState<RowAction | null>(null);
  const [open, setOpen] = useState(false);

  return (
    <>
      <Menu>
        <MenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${name}`} />}>
          <EllipsisIcon />
        </MenuTrigger>
        <MenuContent>
          {actions.map(
            (action) =>
              action && (
                <MenuItem
                  key={action.label}
                  destructive={action.destructive}
                  onClick={() => {
                    setCurrent(action);
                    setOpen(true);
                  }}
                >
                  {action.label}
                </MenuItem>
              ),
          )}
        </MenuContent>
      </Menu>
      <Dialog open={open} onOpenChange={setOpen}>
        {current && <FormDialogPopup key={current.label} {...dialogOf(current)} onSuccess={() => setOpen(false)} />}
      </Dialog>
    </>
  );
}

function dialogOf(action: RowAction): FormDialogContent {
  const { title, description, action: submit, submitLabel, destructive, children } = action;
  return { title, description, action: submit, submitLabel, destructive, children };
}
