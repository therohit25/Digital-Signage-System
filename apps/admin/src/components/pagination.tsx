import type { Page } from '@signage/shared-types';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';

export function Pagination({ page, limit, total }: Omit<Page<unknown>, 'items'>) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages === 1 && page === 1) return null;

  const link = buttonVariants({ variant: 'outline', size: 'sm' });
  return (
    <nav aria-label="Pages" className="flex items-center justify-end gap-3 text-sm">
      {page > 1 && (
        <Link className={link} href={`?page=${Math.min(page - 1, pages)}`}>
          Previous
        </Link>
      )}
      <span>
        Page {page} of {pages}
      </span>
      {page < pages && (
        <Link className={link} href={`?page=${page + 1}`}>
          Next
        </Link>
      )}
    </nav>
  );
}
