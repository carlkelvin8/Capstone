"use client";

import { useEffect, useRef, useState } from "react";
import { Download, LoaderCircle } from "lucide-react";
import { Button } from "@/shared/ui/button";

interface Props {
  filters: { classroomId?: string; fromDate: string; toDate: string };
  disabled?: boolean;
  onQueued: () => void;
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

export function AttendanceExportButton({ filters, disabled, onQueued }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const activeRequest = useRef<AbortController | null>(null);

  useEffect(() => () => activeRequest.current?.abort(), []);

  async function handleExport(): Promise<void> {
    if (activeRequest.current) return;
    const request = new AbortController();
    activeRequest.current = request;
    setBusy(true);
    setMessage("Starting attendance export…");
    try {
      const response = await fetch("/api/teacher/attendance/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(filters),
        signal: request.signal,
      });
      if (response.ok && response.headers.get("content-type")?.includes("text/csv")) {
        const csv = await response.blob();
        request.signal.throwIfAborted();
        saveBlob(csv, `attendance_${filters.fromDate}_${filters.toDate}.csv`);
        setMessage("Attendance export downloaded.");
        return;
      }
      const body = await response.json() as { jobId?: string; error?: string };
      request.signal.throwIfAborted();
      if (!response.ok || !body.jobId) throw new Error(body.error ?? "Could not queue the attendance export.");
      onQueued();
      setMessage("Export queued. Download it from Export history when it is ready.");
    } catch (error) {
      if (!request.signal.aborted) {
        setMessage(error instanceof Error ? error.message : "Could not create the attendance export.");
      }
    } finally {
      activeRequest.current = null;
      if (!request.signal.aborted) setBusy(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col items-start gap-2 sm:flex-none">
      <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={handleExport} disabled={busy || disabled}>
        {busy ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="mr-2 h-4 w-4" aria-hidden="true" />}
        {busy ? "Starting export…" : "Export CSV"}
      </Button>
      {message ? <p role="status" className="max-w-sm text-xs text-muted-foreground">{message}</p> : null}
    </div>
  );
}
