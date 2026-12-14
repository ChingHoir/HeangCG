"use client";

import { Button } from "@/components/ui";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-lg rounded-2xl border border-bad/30 bg-bad-soft p-6">
      <h1 className="text-lg font-bold">Something went wrong</h1>
      <p className="mt-2 text-sm">{error.message || "An unexpected error occurred."}</p>
      {error.digest && <p className="mt-1 text-xs text-muted">Reference: {error.digest}</p>}
      <Button className="mt-4" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
