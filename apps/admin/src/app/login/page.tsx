import { redirect } from 'next/navigation';
import { ActionForm } from '@/components/action-form';
import { CenteredCard } from '@/components/centered-card';
import { TextField } from '@/components/fields';
import { login } from '@/lib/actions';
import { getUser } from '@/lib/session';

export const metadata = { title: 'Sign in' };

export default async function LoginPage() {
  if (await getUser()) redirect('/');

  return (
    <CenteredCard title="Digital Signage CMS" description="Sign in to manage your screens.">
      <ActionForm action={login} submitLabel="Sign in">
        <TextField label="Email" name="email" type="email" autoComplete="username" />
        <TextField label="Password" name="password" type="password" autoComplete="current-password" />
      </ActionForm>
    </CenteredCard>
  );
}
