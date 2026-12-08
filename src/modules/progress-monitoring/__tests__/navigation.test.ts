import { expect, it } from "vitest";
import { assessmentAnalysisQuery, teacherSubmissionBackLink, teacherSubmissionHref } from "../navigation";

const id = "00000000-0000-4000-8000-000000000001";

it("preserves assessment filters and page without accepting an external return destination", () => {
  const inspect = teacherSubmissionHref(id, assessmentAnalysisQuery({
    classroomId: id, assessmentId: id, q: " Algebra & fractions ", page: 4,
    returnTo: "https://example.com",
  }));
  const inspectUrl = new URL(inspect, "http://localhost");
  expect(inspectUrl.pathname).toBe(`/teacher/progress/submissions/${id}`);
  const back = teacherSubmissionBackLink(Object.fromEntries(inspectUrl.searchParams));
  const backUrl = new URL(back.href, "http://localhost");
  expect(backUrl.pathname).toBe("/teacher/progress/assessments");
  expect(backUrl.hash).toBe("#assessment-attempts");
  expect(Object.fromEntries(backUrl.searchParams)).toEqual({
    classroomId: id, assessmentId: id, q: "Algebra & fractions", page: "4",
  });
});

it("returns to both student detail pages and recovers from malformed query values", () => {
  expect(teacherSubmissionBackLink({ studentId: id, questPage: "2", attemptPage: "3" }).href)
    .toBe(`/teacher/progress/students/${id}?questPage=2&attemptPage=3#assessment-attempts`);
  expect(teacherSubmissionBackLink({ studentId: [id, id], page: "bad" }).href)
    .toBe("/teacher/progress/assessments?page=1#assessment-attempts");
});
