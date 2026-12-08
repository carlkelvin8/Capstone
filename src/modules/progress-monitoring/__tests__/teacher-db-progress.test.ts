import { beforeEach, expect, it, vi } from "vitest";
import {
  getTeacherAssessmentAnalytics,
  getTeacherClassroomAnalytics,
  getTeacherProgressOverview,
  getTeacherStudentAnalyticsDetail,
} from "../service";

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/shared/config/env", () => ({
  isSupabaseConfigured: () => true,
  isSqliteMode: () => false,
}));
vi.mock("@/shared/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    rpc: mocks.rpc,
    from: () => { throw new Error("Teacher analytics should not load raw tables"); },
  }),
}));
vi.mock("@/modules/gamification/service", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/modules/gamification/service")>(),
  getConfiguredLevelThresholds: async () => [
    { level: 1, title: "Novice", minXp: 0 },
    { level: 2, title: "Explorer", minXp: 250 },
  ],
}));

const classroom = "00000000-0000-4000-8000-000000000001";
const student = "00000000-0000-4000-8000-000000000002";
const teacher = "00000000-0000-4000-8000-000000000003";

beforeEach(() => mocks.rpc.mockReset());

it("keeps levels driven by configured thresholds and passes roster and activity pages separately", async () => {
  mocks.rpc.mockResolvedValue({ data: { studentRows: [{ verifiedXp: 300 }], totalStudents: 1200 }, error: null });
  await expect(getTeacherProgressOverview(teacher, "teacher", { page: 2, classroomId: classroom }))
    .resolves.toMatchObject({ totalStudents: 1200, studentRows: [{ level: 2, verifiedXp: 300 }] });
  expect(mocks.rpc).toHaveBeenLastCalledWith("get_teacher_progress_summary", expect.objectContaining({
    p_page: 2,
    p_classroom_id: classroom,
    p_class_detail: false,
  }));

  await expect(getTeacherClassroomAnalytics(teacher, "teacher", classroom, { page: 3, activityPage: 4 }))
    .resolves.toMatchObject({ studentRows: [{ level: 2 }] });
  expect(mocks.rpc).toHaveBeenLastCalledWith("get_teacher_progress_summary", expect.objectContaining({
    p_page: 3,
    p_activity_page: 4,
    p_class_detail: true,
  }));
});

it("returns database totals independently of paginated assessment attempts", async () => {
  mocks.rpc.mockResolvedValueOnce({ data: { totalSubmissions: 1200, submissions: [{ submissionId: "one-row" }] }, error: null });
  await expect(getTeacherAssessmentAnalytics(teacher, "teacher", { page: 2, q: " algebra " }))
    .resolves.toEqual({ totalSubmissions: 1200, submissions: [{ submissionId: "one-row" }] });
  expect(mocks.rpc).toHaveBeenLastCalledWith("get_teacher_assessment_analysis", expect.objectContaining({
    p_page: 2,
    p_search: "algebra",
  }));
});

it("respects database authorization and the server rejects a non-staff role before querying", async () => {
  await expect(getTeacherProgressOverview(student, "student")).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(mocks.rpc).not.toHaveBeenCalled();

  mocks.rpc.mockResolvedValue({ data: null, error: null });
  await expect(getTeacherClassroomAnalytics(teacher, "teacher", classroom)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(getTeacherStudentAnalyticsDetail(teacher, "teacher", student, { questPage: "2", attemptPage: "3" }))
    .rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(mocks.rpc).toHaveBeenLastCalledWith("get_teacher_student_progress", {
    p_student_id: student,
    p_quest_page: 2,
    p_attempt_page: 3,
  });
});
