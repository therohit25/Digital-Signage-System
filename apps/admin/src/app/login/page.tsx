import { redirect } from 'next/navigation';
import { ActionForm } from '@/components/action-form';
import { CenteredCard } from '@/components/centered-card';
import { ClearThumbnails } from '@/components/clear-thumbnails';
import { TextField } from '@/components/fields';
import { login } from '@/lib/actions';
import { getUser } from '@/lib/session';

export const metadata = { title: 'Sign in' };

export default async function LoginPage() {
  if (await getUser()) redirect('/');

  return (
    <CenteredCard title="Sign in" description="Manage your screens and what they show.">
      <ClearThumbnails />
      <ActionForm action={login} submitLabel="Sign in">
        <TextField label="Email" name="email" type="email" autoComplete="username" />
        <TextField label="Password" name="password" type="password" autoComplete="current-password" />
      </ActionForm>
    </CenteredCard>
  );
}
