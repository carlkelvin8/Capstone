"use client";

import { useEffect, useRef, useState } from "react";
import { Download, LoaderCircle } from "lucide-react";
import { Button } from "@/shared/ui/button";

interface Props {
  filters: { classroomId?: string; fromDate: string; toDate: string };
  storageKey: string;
}

interface ExportJobStatus {
  status: "queued" | "processing" | "completed" | "failed";
  rowCount: number;
  errorMessage: string | null;
}

function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export function AttendanceExportButton({ filters, storageKey }: Props) {
  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "queued" | "processing" | "failed" | "complete">("idle");
  const [message, setMessage] = useState("");
  const activeRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      setJobId(window.sessionStorage.getItem(storageKey));
    } catch {
      // The current page can still track a job when browser storage is unavailable.
    }
    return () => activeRequest.current?.abort();
  }, [storageKey]);

  function rememberJob(id: string | null): void {
    setJobId(id);
    try {
      if (id) window.sessionStorage.setItem(storageKey, id);
      else window.sessionStorage.removeItem(storageKey);
    } catch {
      // The in-memory ID is sufficient while this page is open.
    }
  }

  async function pollJob(id: string, signal: AbortSignal): Promise<void> {
    setStatus("queued");
    setMessage("Export queued. This page will update when it is ready.");
    for (let attempt = 0; attempt < 60; attempt += 1) {
      signal.throwIfAborted();
      const response = await fetch(`/api/teacher/attendance/export/jobs/${id}`, {
        cache: "no-store",
        signal,
      });
      const body = await response.json() as ExportJobStatus & { error?: string };
      signal.throwIfAborted();
      if (response.status === 404 || response.status === 410) rememberJob(null);
      if (!response.ok) throw new Error(body.error ?? "Could not check export status.");
      if (body.status === "failed") {
        setStatus("failed");
        rememberJob(null);
        setMessage(body.errorMessage ?? "The export failed. Request a new export to try again.");
        return;
      }
      if (body.status === "completed") {
        rememberJob(null);
        setStatus("complete");
        setMessage(`Export ready: ${body.rowCount.toLocaleString()} records.`);
        window.location.assign(`/api/teacher/attendance/export/jobs/${id}/download`);
        return;
      }
      setStatus(body.status);
      setMessage(body.status === "processing"
        ? `Preparing your export (${body.rowCount.toLocaleString()} records so far)…`
        : "Export queued. This page will update when it is ready.");
      await new Promise((resolve) => window.setTimeout(resolve, 10_000));
    }
    setStatus("failed");
    setMessage("The export is still processing. Select Check export to resume status updates.");
  }

  async function handleExport(): Promise<void> {
    if (activeRequest.current) return;
    const request = new AbortController();
    activeRequest.current = request;
    try {
      setStatus("queued");
      setMessage("Starting attendance export…");
      if (jobId) {
        await pollJob(jobId, request.signal);
        return;
      }
      const response = await fetch("/api/teacher/attendance/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(filters),
        signal: request.signal,
      });
      if (response.headers.get("content-type")?.includes("text/csv")) {
        if (!response.ok) throw new Error("Could not create the attendance export.");
        const csv = await response.blob();
        request.signal.throwIfAborted();
        saveBlob(csv, `attendance_${filters.fromDate}_${filters.toDate}.csv`);
        setStatus("complete");
        setMessage("Attendance export downloaded.");
        return;
      }
      const body = await response.json() as { jobId?: string; error?: string };
      request.signal.throwIfAborted();
      if (!response.ok || !body.jobId) throw new Error(body.error ?? "Could not queue the attendance export.");
      rememberJob(body.jobId);
      await pollJob(body.jobId, request.signal);
    } catch (error) {
      if (request.signal.aborted) return;
      setStatus("failed");
      setMessage(error instanceof Error ? error.message : "Could not create the attendance export.");
    } finally {
      activeRequest.current = null;
    }
  }

  const busy = status === "queued" || status === "processing";
  return (
    <div className="flex min-w-0 flex-1 flex-col items-start gap-2 sm:flex-none">
      <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={handleExport} disabled={busy}>
        {busy ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="mr-2 h-4 w-4" aria-hidden="true" />}
        {busy ? "Preparing CSV…" : jobId ? "Check export" : "Export CSV"}
      </Button>
      {message ? <p role="status" aria-live="polite" className="max-w-sm text-xs text-muted-foreground">{message}</p> : null}
    </div>
  );
}
