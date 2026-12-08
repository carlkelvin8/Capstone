import { beforeEach, expect, it, vi } from "vitest";
import TeacherProgressSubmissionRoute from "@/app/(teacher)/teacher/progress/submissions/[submissionId]/page";

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn(),
  canInspect: vi.fn(),
  loadResult: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("Not found"); },
}));
vi.mock("@/modules/authentication/auth", () => ({ requireRole: mocks.requireRole }));
vi.mock("../teacher-db", () => ({ canInspectTeacherProgressSubmission: mocks.canInspect }));
vi.mock("@/modules/assessments/service", () => ({ getStudentAssessmentResultDetail: mocks.loadResult }));
vi.mock("@/modules/assessments/components/AssessmentResultDetailView", () => ({
  AssessmentResultDetailView: () => null,
}));

const teacherId = "00000000-0000-4000-8000-000000000001";
const submissionId = "00000000-0000-4000-8000-000000000002";

function openAttempt(id: string) {
  return TeacherProgressSubmissionRoute({ params: Promise.resolve({ submissionId: id }), searchParams: Promise.resolve({}) });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireRole.mockResolvedValue({ userId: teacherId, profile: { role: "teacher" } });
});

it("checks current class access before loading assessment feedback", async () => {
  mocks.canInspect.mockResolvedValueOnce(false);
  await expect(openAttempt(submissionId)).rejects.toThrow("Not found");
  expect(mocks.canInspect).toHaveBeenCalledWith(teacherId, submissionId);
  expect(mocks.loadResult).not.toHaveBeenCalled();

  mocks.canInspect.mockResolvedValueOnce(true);
  mocks.loadResult.mockResolvedValueOnce({ submissionId });
  await expect(openAttempt(submissionId)).resolves.toBeDefined();
  expect(mocks.loadResult).toHaveBeenCalledWith(teacherId, "teacher", submissionId);
});

it("rejects invalid attempt IDs before querying class access", async () => {
  await expect(openAttempt("not-a-uuid")).rejects.toThrow("Not found");
  expect(mocks.canInspect).not.toHaveBeenCalled();
  expect(mocks.loadResult).not.toHaveBeenCalled();
});
