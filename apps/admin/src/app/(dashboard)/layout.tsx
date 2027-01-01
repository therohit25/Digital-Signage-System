import Link from 'next/link';
import { Brand } from '@/components/brand';
import { NavLink } from '@/components/nav-link';
import { UserMenu } from '@/components/user-menu';
import { requireUser } from '@/lib/session';

export default async function DashboardLayout({ children }: LayoutProps<'/'>) {
  const user = await requireUser();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 bg-brand text-brand-foreground">
        <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center gap-x-6 px-4 py-2 sm:px-6">
          <Link href="/" className="rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/60">
            <Brand />
          </Link>
          {user.role === 'super_admin' && (
            <nav aria-label="Main" className="order-last flex gap-1 max-sm:-mx-3 max-sm:w-full sm:order-none">
              <NavLink variant="bar" href="/organizations">
                Organizations
              </NavLink>
              <NavLink variant="bar" href="/status">
                System status
              </NavLink>
            </nav>
          )}
          <div className="-mr-3 ml-auto">
            <UserMenu name={user.name} />
          </div>
        </div>
      </header>
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6">{children}</div>
    </div>
  );
}
