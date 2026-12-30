'use client';

import { CenteredCard } from '@/components/centered-card';
import { Button } from '@/components/ui/button';

export default function ErrorPage() {
  return (
    <CenteredCard
      title="Something went wrong"
      description="The server may be starting up or unreachable. Try again in a moment."
    >
      <Button onClick={() => window.location.reload()}>Try again</Button>
    </CenteredCard>
  );
}
