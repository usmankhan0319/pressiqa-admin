"use client";

import { Button } from "@/components/admin/ui";

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="a-card mx-auto mt-10 max-w-lg p-8 text-center" role="alert">
      <h1 className="font-display text-[28px] text-fg">Something went wrong</h1>
      <p className="mt-2 text-[13.5px] text-muted">
        This screen failed to load. {error.digest ? `Reference: ${error.digest}` : "Try again, or go back to the dashboard."}
      </p>
      <div className="mt-6 flex justify-center gap-2">
        <Button variant="primary" onClick={reset}>
          Try again
        </Button>
        {/* A full page load on purpose: it resets whatever client state made this screen fail. */}
        <a href="/admin/" className="a-btn a-btn-secondary">
          Dashboard
        </a>
      </div>
    </div>
  );
}
