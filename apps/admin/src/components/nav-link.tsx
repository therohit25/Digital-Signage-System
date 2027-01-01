'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

/** `bar` is for the coloured bar at the top, `side` for the menu of an organization. */
export function NavLink({
  href,
  variant,
  children,
}: {
  href: string;
  variant: 'bar' | 'side';
  children: ReactNode;
}) {
  const pathname = usePathname();
  const current = pathname === href || pathname.startsWith(`${href}/`);
  const link = useRef<HTMLAnchorElement>(null);

  // On phones the menu is a row that scrolls sideways.
  useEffect(() => {
    if (current) link.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [current]);

  return (
    <Link
      ref={link}
      href={href}
      aria-current={current ? 'page' : undefined}
      className={cn(
        'flex h-9 shrink-0 items-center gap-2.5 rounded-lg px-3 text-sm whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/60 [&_svg]:size-4',
        variant === 'bar'
          ? 'text-brand-foreground/75 hover:text-brand-foreground aria-[current]:bg-white/12 aria-[current]:text-brand-foreground'
          : 'text-muted-foreground hover:bg-muted hover:text-foreground aria-[current]:bg-accent aria-[current]:font-medium aria-[current]:text-foreground aria-[current]:[&_svg]:text-primary',
      )}
    >
      {children}
    </Link>
  );
}
