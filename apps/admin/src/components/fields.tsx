'use client';

import type { OrganizationRole, ScheduleResponse } from '@signage/shared-types';
import { type ComponentProps, useId } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from '@/components/ui/native-select';
import type { Choice } from '@/lib/all-pages';
import { WEEKDAYS } from '@/lib/format';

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

/** With `emptyLabel`, choosing nothing is allowed. */
export function ChoiceField({
  label,
  name,
  choices,
  defaultValue,
  emptyLabel,
}: {
  label: string;
  name: string;
  choices: Choice[];
  defaultValue?: string | null;
  emptyLabel?: string;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect id={id} name={name} defaultValue={defaultValue ?? undefined} className="w-full">
        {emptyLabel && <NativeSelectOption value="">{emptyLabel}</NativeSelectOption>}
        {choices.map((choice) => (
          <NativeSelectOption key={choice.id} value={choice.id}>
            {choice.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

export function GroupMembersField({
  devices,
  groupId,
}: {
  devices: (Choice & { groupId: string | null; groupName: string | null })[];
  groupId: string | null;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">Devices</legend>
      <div className="flex max-h-52 flex-col gap-2 overflow-y-auto rounded-lg border p-3 text-sm">
        {devices.length === 0 && <p className="text-muted-foreground">No devices yet.</p>}
        {devices.map((device) => (
          <label key={device.id} className="flex min-h-8 items-center gap-2.5">
            <input
              className="size-4 accent-primary"
              type="checkbox"
              name="deviceIds"
              value={device.id}
              defaultChecked={groupId !== null && device.groupId === groupId}
            />
            {device.name}
            {device.groupId !== null && device.groupId !== groupId && (
              <span className="text-muted-foreground">(now in {device.groupName})</span>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ScheduleFields({
  schedule,
  playlists,
  groups,
  devices,
}: {
  schedule?: ScheduleResponse;
  playlists: Choice[];
  groups: Choice[];
  devices: Choice[];
}) {
  const id = useId();
  const targets = [
    { type: 'group', label: 'Groups', choices: groups },
    { type: 'device', label: 'Devices', choices: devices },
  ];
  return (
    <>
      <TextField
        label="Name"
        name="name"
        maxLength={100}
        placeholder="Lunch menu"
        defaultValue={schedule?.name}
      />
      <ChoiceField
        label="Playlist"
        name="playlistId"
        choices={playlists}
        defaultValue={schedule?.playlistId}
      />
      <div className="flex flex-col gap-2">
        <Label htmlFor={id}>Show on</Label>
        <NativeSelect
          id={id}
          name="target"
          defaultValue={schedule && `${schedule.target.type}:${schedule.target.id}`}
          className="w-full"
        >
          {targets.map(
            ({ type, label, choices }) =>
              choices.length > 0 && (
                <NativeSelectOptGroup key={type} label={label}>
                  {choices.map((choice) => (
                    <NativeSelectOption key={choice.id} value={`${type}:${choice.id}`}>
                      {choice.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelectOptGroup>
              ),
          )}
        </NativeSelect>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Weekdays</legend>
        <div className="grid grid-cols-7 gap-1.5 text-sm">
          {WEEKDAYS.map((name, index) => (
            <label
              key={name}
              className="flex h-10 cursor-pointer items-center justify-center rounded-lg border border-input text-muted-foreground select-none has-checked:border-primary has-checked:bg-primary has-checked:font-medium has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <input
                className="sr-only"
                type="checkbox"
                name="days"
                value={index + 1}
                defaultChecked={schedule?.days.includes(index + 1) ?? true}
              />
              {name}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-4">
        <TextField
          label="First day"
          name="startDate"
          type="date"
          // Swedish dates have the format that date fields need.
          defaultValue={schedule?.startDate ?? new Date().toLocaleDateString('sv-SE')}
        />
        <TextField
          label="Last day (optional)"
          name="endDate"
          type="date"
          required={false}
          defaultValue={schedule?.endDate ?? ''}
        />
        <TextField label="From" name="startTime" type="time" defaultValue={schedule?.startTime ?? '09:00'} />
        <TextField label="Until" name="endTime" type="time" defaultValue={schedule?.endTime ?? '17:00'} />
      </div>
      <p className="text-xs text-muted-foreground">
        Applies on these weekdays between these times, in the time zone of each TV&apos;s location. If
        “Until” is earlier than “From”, it ends the next day. If both are the same, it runs all day.
      </p>
      <TextField
        label="Priority"
        name="priority"
        type="number"
        min={1}
        max={10}
        defaultValue={schedule?.priority ?? 5}
        hint="1 to 10. When schedules overlap, the highest wins. If equal, a schedule for one device wins over one for a group, then the newest."
      />
    </>
  );
}

export function PairingCodeField() {
  return (
    <TextField
      label="Code on the TV"
      name="code"
      autoComplete="off"
      autoCapitalize="characters"
      spellCheck={false}
      maxLength={10}
      placeholder="ABC-DEF"
      className="h-12 text-center font-mono text-xl tracking-[0.2em] uppercase md:text-xl"
      hint="Open the player on the TV to see its code."
    />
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
