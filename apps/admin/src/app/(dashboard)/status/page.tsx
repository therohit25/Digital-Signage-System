import type { ReadinessResponse } from '@signage/shared-types';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getApi } from '@/lib/api';
import { requireUser } from '@/lib/session';

export const metadata = { title: 'System status' };

export default async function StatusPage() {
  await requireUser();
  const readiness = await getReadiness();

  return (
    <main className="py-6 lg:py-8">
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>
          <h1>System status</h1>
        </CardTitle>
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
          <Badge variant={up ? 'success' : 'destructive'}>{up ? 'Up' : 'Down'}</Badge>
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
