// @vitest-environment node

import { beforeEach, expect, it, vi } from "vitest";
import { decodeKeysetCursor } from "@/shared/utils/keyset-cursor";
import { GET } from "@/app/api/teacher/attendance/export/jobs/route";

const mocks = vi.hoisted(() => ({ session: vi.fn(), rpc: vi.fn() }));
vi.mock("@/modules/authentication/auth", () => ({ getCurrentSession: mocks.session }));
vi.mock("@/shared/config/env", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/shared/config/env")>(),
  isSqliteMode: () => false,
}));
vi.mock("@/shared/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ rpc: mocks.rpc }),
}));

const url = "http://localhost/api/teacher/attendance/export/jobs";
const createdAt = "2026-12-08T01:00:00.123456+00:00";

function job(n: number, status: string) {
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    classroom_name: "Math",
    from_date: "2026-12-01",
    to_date: "2026-12-08",
    status,
    row_count: 500,
    created_at: createdAt,
    expires_at: null,
    error_message: null,
  };
}

beforeEach(() => {
  mocks.rpc.mockReset();
  mocks.session.mockReset().mockResolvedValue({ profile: { role: "teacher" } });
});

it("lists active jobs separately and uses the tenth terminal row as the older-page cursor", async () => {
  const completed = Array.from({ length: 11 }, (_, index) => job(11 - index, "completed"));
  const boundary = job(2, "completed");
  const older = job(1, "completed");
  mocks.rpc.mockResolvedValueOnce({ data: [job(12, "processing"), ...completed], error: null });
  const response = await GET(new Request(url));
  const page = await response.json();
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(page.active).toEqual([expect.objectContaining({ id: job(12, "").id, rowCount: 500 })]);
  expect(page.recent).toHaveLength(10);
  expect(decodeKeysetCursor(page.nextCursor)).toEqual({ id: boundary.id, sortValue: createdAt });

  mocks.rpc.mockResolvedValueOnce({ data: [job(12, "processing"), older], error: null });
  const next = await GET(new Request(`${url}?cursor=${page.nextCursor}`));
  expect(await next.json()).toMatchObject({ recent: [expect.objectContaining({ id: older.id })], nextCursor: null });
  expect(mocks.rpc).toHaveBeenLastCalledWith("list_attendance_export_jobs", {
    p_before_at: createdAt,
    p_before_id: boundary.id,
  });
});

it("rejects non-teachers and bad cursors before reading export jobs", async () => {
  mocks.session.mockResolvedValueOnce(null).mockResolvedValueOnce({ profile: { role: "student" } });
  expect((await GET(new Request(url))).status).toBe(401);
  expect((await GET(new Request(url))).status).toBe(403);
  expect((await GET(new Request(`${url}?cursor=bad&cursor=duplicate`))).status).toBe(400);
  expect((await GET(new Request(`${url}?cursor=bad`))).status).toBe(400);
  expect(mocks.rpc).not.toHaveBeenCalled();
});
