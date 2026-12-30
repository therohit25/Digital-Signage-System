'use client';

import type { OrganizationRole } from '@signage/shared-types';
import { type ComponentProps, useId } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';

export function TextField({
  label,
  hint,
  ...input
}: { label: string; hint?: string } & ComponentProps<'input'>) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} required aria-describedby={hint && `${id}-hint`} {...input} />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

export function NewPasswordField({ label, name, hint }: { label: string; name: string; hint?: string }) {
  return (
    <TextField
      label={label}
      name={name}
      type="password"
      autoComplete="new-password"
      minLength={12}
      maxLength={128}
      hint={hint ?? 'At least 12 characters.'}
    />
  );
}

export function RoleField({ defaultValue = 'viewer' }: { defaultValue?: OrganizationRole }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>Role</Label>
      <NativeSelect id={id} name="role" defaultValue={defaultValue} className="w-full">
        <NativeSelectOption value="viewer">Viewer (read only)</NativeSelectOption>
        <NativeSelectOption value="org_admin">Admin</NativeSelectOption>
      </NativeSelect>
    </div>
  );
}

/** Use inside a dialog only: the server may know a different list of time zones. */
export function TimezoneField({ defaultValue }: { defaultValue?: string }) {
  const id = useId();
  const selected = defaultValue ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zones = [...new Set(['UTC', selected, ...Intl.supportedValuesOf('timeZone')])].sort();
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>Time zone</Label>
      <NativeSelect id={id} name="timezone" defaultValue={selected} className="w-full">
        {zones.map((zone) => (
          <NativeSelectOption key={zone} value={zone}>
            {zone.replaceAll('_', ' ')}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}
