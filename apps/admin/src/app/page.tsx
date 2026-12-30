import { redirect } from 'next/navigation';
import { homePath, requireUser } from '@/lib/session';

export default async function HomePage() {
  redirect(homePath(await requireUser()));
}
