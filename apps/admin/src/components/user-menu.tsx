'use client';

import { ChevronDownIcon, KeyRoundIcon, LogOutIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { startTransition } from 'react';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/menu';
import { logout } from '@/lib/actions';

export function UserMenu({ name }: { name: string }) {
  const router = useRouter();
  return (
    <Menu>
      <MenuTrigger className="flex h-9 max-w-48 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm outline-none hover:bg-white/10 focus-visible:ring-3 focus-visible:ring-ring/60">
        <span className="truncate">{name}</span>
        <ChevronDownIcon className="size-4 shrink-0 opacity-70" />
      </MenuTrigger>
      <MenuContent>
        <MenuItem onClick={() => router.push('/change-password')}>
          <KeyRoundIcon />
          Change password
        </MenuItem>
        <MenuItem onClick={() => startTransition(() => logout())}>
          <LogOutIcon />
          Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
