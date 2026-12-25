'use client';
import { Button } from '@nivo/ui';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="wrap py-24">
      <h1 className="text-3xl">We couldn’t load the store.</h1>
      <p className="muted my-4">Please check your connection or try again in a moment.</p>
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
