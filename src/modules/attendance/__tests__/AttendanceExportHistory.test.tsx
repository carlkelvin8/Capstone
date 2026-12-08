import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AttendanceExportHistory } from "../components/AttendanceExportHistory";
import type { AttendanceExportJob } from "../export-history";

const ready: AttendanceExportJob = {
  id: "00000000-0000-4000-8000-000000000001",
  classroomName: "Grade 5 Math",
  fromDate: "2026-12-01",
  toDate: "2026-12-08",
  status: "completed",
  rowCount: 732,
  createdAt: "2026-12-08T05:00:00Z",
  expiresAt: "2026-12-09T05:00:00Z",
  errorMessage: null,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("loads pending jobs on a fresh mount and exposes a download after the job becomes ready", async () => {
  const fetchHistory = vi.fn()
    .mockResolvedValueOnce(Response.json({
      active: [{ ...ready, status: "queued", rowCount: 500, expiresAt: null }],
      recent: [],
      nextCursor: null,
    }))
    .mockResolvedValueOnce(Response.json({ active: [], recent: [ready], nextCursor: null }));
  vi.stubGlobal("fetch", fetchHistory);
  const view = render(<AttendanceExportHistory revision={0} />);
  expect(await screen.findByText("Queued")).toBeInTheDocument();
  expect(screen.getByText(/500 records prepared/)).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /Download CSV/ })).not.toBeInTheDocument();

  view.unmount();
  render(<AttendanceExportHistory revision={0} />);
  expect(await screen.findByRole("link", { name: /Download CSV for Grade 5 Math/ })).toHaveAttribute(
    "href",
    `/api/teacher/attendance/export/jobs/${ready.id}/download`,
  );
  expect(screen.getByText(/732 records/)).toBeInTheDocument();
  expect(fetchHistory).toHaveBeenCalledTimes(2);
});

it("can open an older page while still showing active exports", async () => {
  const active = [{ ...ready, id: "active-job", classroomName: "Grade 6", status: "processing", expiresAt: null }];
  const fetchHistory = vi.fn()
    .mockResolvedValueOnce(Response.json({ active, recent: [ready], nextCursor: "next-page" }))
    .mockResolvedValueOnce(Response.json({ active, recent: [], nextCursor: null }));
  vi.stubGlobal("fetch", fetchHistory);
  render(<AttendanceExportHistory revision={0} />);
  fireEvent.click(await screen.findByRole("button", { name: "Older exports" }));
  expect(await screen.findByText("No more exports are available.")).toBeInTheDocument();
  expect(screen.getByText("Processing")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Newest exports" })).toBeEnabled();
  expect(fetchHistory).toHaveBeenLastCalledWith(expect.stringContaining("?cursor=next-page"), expect.anything());
});
