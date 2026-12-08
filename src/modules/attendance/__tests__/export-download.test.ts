// @vitest-environment node

import { expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock("@/modules/authentication/auth", () => ({
  getCurrentSession: async () => ({
    userId: "00000000-0000-4000-8000-000000000099",
    profile: { role: "teacher" },
  }),
}));
vi.mock("@/shared/supabase/server", () => ({
  createSupabaseServerClient: async () => {
    const query = {
      select: () => query,
      eq: () => query,
      maybeSingle: async () => ({
        data: {
          status: "completed",
          from_date: "2026-12-01",
          to_date: "2026-12-06",
          chunk_count: 2,
          expires_at: new Date(Date.now() + 60_000).toISOString(),
        },
        error: null,
      }),
    };
    return {
      from: () => query,
    };
  },
}));
vi.mock("@/shared/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    storage: { from: () => ({ download: mocks.download }) },
  }),
}));

import { GET } from "@/app/api/teacher/attendance/export/jobs/[jobId]/download/route";

it("streams a multi-part CSV with one UTF-8 BOM and one header", async () => {
  mocks.download
    .mockResolvedValueOnce({ data: new Blob(["\uFEFFName\r\nPeña\r\n"]), error: null })
    .mockResolvedValueOnce({ data: new Blob(["\uFEFFName\r\nMuñoz\r\n"]), error: null });

  const jobId = "00000000-0000-4000-8000-000000000001";
  const result = await GET(new Request("http://localhost"), { params: Promise.resolve({ jobId }) });
  const bytes = new Uint8Array(await result.arrayBuffer());

  expect(result.status).toBe(200);
  expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
  expect(new TextDecoder().decode(bytes)).toBe("Name\r\nPeña\r\nMuñoz\r\n");
  expect(mocks.download.mock.calls).toEqual([
    [`${jobId}/chunk-00000.csv`],
    [`${jobId}/chunk-00001.csv`],
  ]);
});
