'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

export function NavLink({ href, children }: { href: string; children: string }) {
  const pathname = usePathname();
  const current = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={current ? 'page' : undefined}
      className={cn(
        'border-b-2 border-transparent py-2 text-sm text-muted-foreground hover:text-foreground',
        current && 'border-primary font-medium text-foreground',
      )}
    >
      {children}
    </Link>
  );
}
