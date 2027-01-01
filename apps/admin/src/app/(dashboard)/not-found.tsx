import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex flex-col items-start gap-2 py-10">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="text-muted-foreground">It does not exist, or you do not have access to it.</p>
      <Link href="/" className="underline underline-offset-4">
        Go to the start page
      </Link>
    </div>
  );
}
