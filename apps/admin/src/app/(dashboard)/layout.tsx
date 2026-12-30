import Link from 'next/link';
import { NavLink } from '@/components/nav-link';
import { Button } from '@/components/ui/button';
import { logout } from '@/lib/actions';
import { requireUser } from '@/lib/session';

export default async function DashboardLayout({ children }: LayoutProps<'/'>) {
  const user = await requireUser();

  return (
    <>
      <header className="border-b">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-2">
          <Link href="/" className="font-semibold">
            Digital Signage CMS
          </Link>
          {user.role === 'super_admin' && (
            <nav aria-label="Main" className="flex gap-4">
              <NavLink href="/organizations">Organizations</NavLink>
              <NavLink href="/status">System status</NavLink>
            </nav>
          )}
          <div className="ml-auto flex items-center gap-4 text-sm">
            <span className="text-muted-foreground">{user.name}</span>
            <Link href="/change-password" className="underline-offset-4 hover:underline">
              Change password
            </Link>
            <form action={logout}>
              <Button type="submit" variant="outline" size="sm">
                Sign out
              </Button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-8">{children}</main>
    </>
  );
}
