import type { ReadinessResponse } from '@signage/shared-types';
import { connection } from 'next/server';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getApi } from '@/lib/api';

export default async function HomePage() {
  // Check on every request, not once at build time.
  await connection();
  const readiness = await getReadiness();

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">Digital Signage CMS</h1>
      <Card>
        <CardHeader>
          <CardTitle>System status</CardTitle>
          <CardDescription>Reload the page to check again.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="flex flex-col gap-3">
            <StatusRow label="API" up={readiness !== null} />
            <StatusRow label="Database" up={readiness && readiness.checks.database === 'up'} />
          </dl>
        </CardContent>
      </Card>
    </main>
  );
}

/** `up` is null when the state cannot be determined. */
function StatusRow({ label, up }: { label: string; up: boolean | null }) {
  return (
    <div className="flex items-center justify-between">
      <dt>{label}</dt>
      <dd>
        {up === null ? (
          <Badge variant="outline">Unknown</Badge>
        ) : (
          <Badge variant={up ? 'secondary' : 'destructive'}>{up ? 'Up' : 'Down'}</Badge>
        )}
      </dd>
    </div>
  );
}

async function getReadiness(): Promise<ReadinessResponse | null> {
  const api = getApi();
  try {
    return await api.health.ready();
  } catch (error) {
    console.error('API readiness check failed:', error);
    return null;
  }
}
