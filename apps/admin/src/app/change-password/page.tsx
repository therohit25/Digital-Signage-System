import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActionForm } from '@/components/action-form';
import { CenteredCard } from '@/components/centered-card';
import { NewPasswordField, TextField } from '@/components/fields';
import { Button } from '@/components/ui/button';
import { changePassword, logout } from '@/lib/actions';
import { getUser } from '@/lib/session';

export const metadata = { title: 'Change password' };

export default async function ChangePasswordPage() {
  // Not requireUser, which sends people with a temporary password here.
  const user = await getUser();
  if (!user) redirect('/login');

  return (
    <CenteredCard
      title="Change password"
      description={
        user.mustChangePassword
          ? 'Replace your temporary password to continue.'
          : 'This signs you out on your other devices.'
      }
    >
      <div className="flex flex-col gap-4">
        <ActionForm action={changePassword} submitLabel="Change password">
          <TextField
            label="Current password"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
          />
          <NewPasswordField label="New password" name="newPassword" />
          <NewPasswordField label="Repeat new password" name="confirmPassword" hint="" />
        </ActionForm>
        {user.mustChangePassword ? (
          <form action={logout}>
            <Button type="submit" variant="link" className="w-full">
              Sign out
            </Button>
          </form>
        ) : (
          <Link href="/" className="text-center text-sm underline-offset-4 hover:underline">
            Cancel
          </Link>
        )}
      </div>
    </CenteredCard>
  );
}
