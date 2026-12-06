import { beforeEach, describe, expect, it, vi } from "vitest";
import { decodeKeysetCursor, encodeKeysetCursor } from "@/shared/utils/keyset-cursor";

const mocks = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/shared/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ from: mocks.from }),
}));

interface SubmissionRow {
  id: string;
  assessment_id: string;
  attempt_number: number;
  assessment_version: number;
  assessment_title_snapshot: string;
  score_percent: number;
  passed: boolean;
  submitted_at: string;
  assessment: { title: string } | null;
}

function queryBuilder(result: { data: unknown; error: null; count?: number }) {
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    lt: vi.fn(() => builder),
    order: vi.fn(() => builder),
    limit: vi.fn(() => builder),
    then: (resolve: (value: typeof result) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return builder;
}

const studentId = "11111111-1111-4111-8111-111111111111";
const assessmentId = "22222222-2222-4222-8222-222222222222";
const cursorId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const timestamp = "2026-12-06T12:00:00.000Z";

function submission(id: string, submittedAt: string): SubmissionRow {
  return {
    id,
    assessment_id: assessmentId,
    attempt_number: 1,
    assessment_version: 2,
    assessment_title_snapshot: "Fractions",
    score_percent: 90,
    passed: true,
    submitted_at: submittedAt,
    assessment: { title: "Fractions" },
  };
}

const { fetchStudentAssessmentHistory } = await import("../db");

describe("student assessment history keyset pagination", () => {
  beforeEach(() => mocks.from.mockReset());

  it("fills a page across matching timestamps and emits the last visible row as its cursor", async () => {
    const countQuery = queryBuilder({ data: null, error: null, count: 42 });
    const sameTimestampQuery = queryBuilder({
      data: [submission("00000000-0000-4000-8000-000000000001", timestamp)],
      error: null,
    });
    const olderTimestampQuery = queryBuilder({
      data: [
        submission("00000000-0000-4000-8000-000000000003", "2026-12-05T12:00:00.000Z"),
        submission("00000000-0000-4000-8000-000000000002", "2026-12-04T12:00:00.000Z"),
      ],
      error: null,
    });
    mocks.from
      .mockReturnValueOnce(countQuery)
      .mockReturnValueOnce(sameTimestampQuery)
      .mockReturnValueOnce(olderTimestampQuery);

    const cursor = encodeKeysetCursor({ sortValue: timestamp, id: cursorId });
    const result = await fetchStudentAssessmentHistory(studentId, cursor, 2);

    expect(result.totalCount).toBe(42);
    expect(result.rows.map((row) => row.id)).toEqual([
      "00000000-0000-4000-8000-000000000001",
      "00000000-0000-4000-8000-000000000003",
    ]);
    expect(decodeKeysetCursor(result.nextCursor ?? undefined)).toEqual({
      sortValue: "2026-12-05T12:00:00.000Z",
      id: "00000000-0000-4000-8000-000000000003",
    });
    expect(sameTimestampQuery.eq).toHaveBeenCalledWith("submitted_at", timestamp);
    expect(olderTimestampQuery.lt).toHaveBeenCalledWith("submitted_at", timestamp);
    expect(sameTimestampQuery.limit).toHaveBeenCalledWith(3);
    expect(olderTimestampQuery.limit).toHaveBeenCalledWith(2);
  });

  it("rejects malformed cursors before querying submissions", async () => {
    await expect(fetchStudentAssessmentHistory(studentId, "%%%", 30))
      .rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(mocks.from).not.toHaveBeenCalled();
  });
});
