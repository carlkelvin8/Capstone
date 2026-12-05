import type { ReactNode } from "react";

export default function StudentLoading(): ReactNode {
  return (
    <div role="status" aria-label="Loading student page" className="space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-8 w-56 rounded-lg bg-muted" />
        <div className="h-4 w-80 max-w-full rounded bg-muted/70" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="space-y-4 rounded-2xl border bg-card p-5">
            <div className="h-36 rounded-xl bg-muted/70" />
            <div className="h-5 w-2/3 rounded bg-muted" />
            <div className="h-4 w-full rounded bg-muted/60" />
            <div className="h-10 w-32 rounded-lg bg-muted/70" />
          </div>
        ))}
      </div>
    </div>
  );
}
