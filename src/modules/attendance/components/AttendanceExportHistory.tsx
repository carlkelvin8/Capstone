"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import type { AttendanceExportHistoryPage, AttendanceExportJob } from "../export-history";

const STATUS_LABELS: Record<AttendanceExportJob["status"], string> = {
  queued: "Queued",
  processing: "Processing",
  completed: "Ready",
  failed: "Failed",
};

const schoolTime = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila",
});

function ExportRow({ job }: { job: AttendanceExportJob }) {
  const ready = job.status === "completed";
  const failed = job.status === "failed";

  return (
    <li className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="break-words text-sm font-medium">{job.classroomName}</p>
          <Badge variant={ready ? "default" : failed ? "destructive" : "secondary"}>{STATUS_LABELS[job.status]}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">{job.fromDate} to {job.toDate}</p>
        <p className="text-xs text-muted-foreground">
          Requested <time dateTime={job.createdAt}>{schoolTime.format(new Date(job.createdAt))}</time>
          {ready ? ` · ${job.rowCount.toLocaleString()} records` : null}
          {!ready && !failed && job.rowCount > 0 ? ` · ${job.rowCount.toLocaleString()} records prepared` : null}
        </p>
        {ready && job.expiresAt ? (
          <p className="text-xs text-muted-foreground">
            Available until <time dateTime={job.expiresAt}>{schoolTime.format(new Date(job.expiresAt))} PHT</time>
          </p>
        ) : null}
        {failed ? <p className="text-sm text-destructive">{job.errorMessage ?? "Export failed. Request a new CSV to try again."}</p> : null}
      </div>
      {ready ? (
        <Button asChild size="sm" variant="outline" className="w-full shrink-0 sm:w-auto">
          <a href={`/api/teacher/attendance/export/jobs/${job.id}/download`} aria-label={`Download CSV for ${job.classroomName}, ${job.fromDate} to ${job.toDate}`}>
            <Download className="h-4 w-4" aria-hidden="true" />Download CSV
          </a>
        </Button>
      ) : null}
    </li>
  );
}

export function AttendanceExportHistory({ revision }: { revision: number }) {
  const [cursor, setCursor] = useState<string | null>(null);
  const [history, setHistory] = useState<AttendanceExportHistoryPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestRef = useRef<AbortController | null>(null);

  const refresh = useCallback(async (interactive: boolean) => {
    if (requestRef.current && !interactive) return;
    requestRef.current?.abort();
    const request = new AbortController();
    requestRef.current = request;
    if (interactive) setLoading(true);

    try {
      const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
      const response = await fetch(`/api/teacher/attendance/export/jobs${query}`, {
        signal: request.signal,
        cache: "no-store",
      });
      const body = await response.json() as AttendanceExportHistoryPage & { error?: string };
      if (request.signal.aborted) return;
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) setHistory(null);
        throw new Error(body.error ?? "Could not load export history. Try again.");
      }
      setHistory(body);
      setError("");
    } catch (failure) {
      if (!request.signal.aborted) {
        setError(failure instanceof Error ? failure.message : "Could not load export history. Try again.");
      }
    } finally {
      if (requestRef.current === request) {
        requestRef.current = null;
        setLoading(false);
      }
    }
  }, [cursor]);

  useEffect(() => {
    void refresh(true);
    return () => {
      requestRef.current?.abort();
      requestRef.current = null;
    };
  }, [refresh, revision]);

  const hasActiveJobs = Boolean(history?.active.length);
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh(false);
    };
    document.addEventListener("visibilitychange", onVisible);
    const timer = hasActiveJobs ? window.setInterval(onVisible, 15_000) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, [hasActiveJobs, refresh]);

  function showPage(next: string | null) {
    setHistory(null);
    setError("");
    setLoading(true);
    setCursor(next);
  }

  return (
    <section aria-labelledby="attendance-export-history" className="space-y-4 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="attendance-export-history" className="font-semibold">Export history</h2>
          <p className="text-sm text-muted-foreground">Exports run in the background. Ready files are available for 24 hours.</p>
        </div>
        <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => void refresh(true)}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />Refresh
        </Button>
      </div>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {!history && loading ? <p role="status" className="text-sm text-muted-foreground">Loading exports…</p> : null}
      {history ? (
        <>
          {history.active.length > 0 ? (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">In progress</h3>
              <ul className="space-y-2">{history.active.map((job) => <ExportRow key={job.id} job={job} />)}</ul>
            </div>
          ) : null}
          {history.recent.length > 0 ? (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Ready and failed exports</h3>
              <ul className="space-y-2">{history.recent.map((job) => <ExportRow key={job.id} job={job} />)}</ul>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {cursor ? "No more exports are available." : hasActiveJobs ? "Files appear here when ready." : "No exports yet. Select Export CSV to get started."}
            </p>
          )}
        </>
      ) : null}
      {cursor || history?.nextCursor ? (
        <nav aria-label="Export history pages" className="flex flex-wrap gap-2">
          {cursor ? <Button type="button" size="sm" variant="outline" disabled={loading} onClick={() => showPage(null)}>Newest exports</Button> : null}
          {history?.nextCursor ? (
            <Button type="button" size="sm" variant="outline" disabled={loading} onClick={() => showPage(history.nextCursor)}>
              Older exports
            </Button>
          ) : null}
        </nav>
      ) : null}
    </section>
  );
}
