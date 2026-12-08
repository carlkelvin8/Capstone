import type { ReactNode } from "react";

export default function TeacherLoading(): ReactNode {
  return (
    <div role="status" aria-label="Loading teacher page" className="space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-8 w-56 rounded-lg bg-muted" />
        <div className="h-4 w-80 max-w-full rounded bg-muted/70" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="space-y-3 rounded-2xl border bg-card p-5">
            <div className="h-4 w-24 rounded bg-muted/70" />
            <div className="h-8 w-16 rounded bg-muted" />
            <div className="h-3 w-32 rounded bg-muted/60" />
          </div>
        ))}
      </div>
      <div className="h-64 rounded-2xl border bg-card p-5">
        <div className="h-5 w-48 rounded bg-muted" />
      </div>
    </div>
  );
}
