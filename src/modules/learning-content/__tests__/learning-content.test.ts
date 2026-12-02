import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveLearningUnitAction } from "../actions";
import {
  assertContentAuthorAccess,
  assertContentOwnership,
  assertPublishedForStudent,
} from "../auth";
import { sanitizeQuestionsForStudent } from "../db";
import {
  assertMagicBytesMatchMime,
  validateEducationalUpload,
} from "../file-validation";
import { lessonCmsSchema } from "../schemas";
import { getStudentAssessmentForAttempt } from "../service";
import {
  validateAssessmentBeforePublish,
  validateLessonBeforePublish,
  validateMiniGameBeforePublish,
  validateQuestBeforePublish,
  validateUnitBeforePublish,
} from "../validation";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/shared/config/env", () => ({
  isSupabaseConfigured: () => true,
}));

const mockGetCurrentSession = vi.fn();
vi.mock("@/modules/authentication/auth", () => ({
  getCurrentSession: () => mockGetCurrentSession(),
}));

const mockRecordSecurityEvent = vi.fn(async (_payload: unknown) => undefined);
vi.mock("@/modules/system-security/service", () => ({
  recordSecurityEvent: (payload: unknown) => mockRecordSecurityEvent(payload),
}));

const mockSupabaseFrom = vi.fn();
vi.mock("@/shared/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from: mockSupabaseFrom,
  }),
}));

const mockFetchAssessmentCmsById = vi.fn();
const mockRecordContentVersionSnapshot = vi.fn();

vi.mock("../db", async () => {
  const actual = await vi.importActual<typeof import("../db")>("../db");
  return {
    ...actual,
    fetchAssessmentCmsById: (...args: unknown[]) =>
      mockFetchAssessmentCmsById(...args),
    recordContentVersionSnapshot: (...args: unknown[]) =>
      mockRecordContentVersionSnapshot(...args),
  };
});

const TEACHER_A = "00000000-0000-4000-8000-000000000001";
const TEACHER_B = "00000000-0000-4000-8000-000000000002";
const SUBJECT_ID = "00000000-0000-4000-8000-000000000010";
const GRADE_ID = "00000000-0000-4000-8000-000000000020";
const UNIT_ID = "00000000-0000-4000-8000-000000000030";
const ASSESS_ID = "00000000-0000-4000-8000-000000000040";

describe("learning-content CMS module", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentSession.mockResolvedValue({
      userId: TEACHER_A,
      email: "teachera@school.edu",
      profile: {
        id: TEACHER_A,
        role: "teacher",
        is_active: true,
      },
    });
  });

  it("enforces teacher ownership and blocks student access to unpublished content", () => {
    expect(() => assertContentAuthorAccess("teacher")).not.toThrow();
    expect(() => assertContentAuthorAccess("student")).toThrow();

    expect(() =>
      assertContentOwnership(TEACHER_A, TEACHER_A, "teacher")
    ).not.toThrow();
    expect(() =>
      assertContentOwnership(TEACHER_B, TEACHER_A, "teacher")
    ).toThrow("another teacher");
    expect(() =>
      assertContentOwnership(TEACHER_B, TEACHER_A, "admin")
    ).not.toThrow();

    expect(() => assertPublishedForStudent("draft", "student")).toThrow(
      "Unpublished"
    );
    expect(() =>
      assertPublishedForStudent("published", "student")
    ).not.toThrow();
  });

  it("validates all content relationships before publication", () => {
    expect(() =>
      validateUnitBeforePublish({
        title: "Fractions",
        subject_id: SUBJECT_ID,
        grade_level_id: GRADE_ID,
        objectives: [],
      })
    ).toThrow("learning objective");

    expect(() =>
      validateLessonBeforePublish({
        module_id: UNIT_ID,
        instructions: "",
        body_markdown: "Valid body content here.",
      })
    ).toThrow("instructions");

    expect(() =>
      validateQuestBeforePublish({
        learning_module_id: UNIT_ID,
        game_map_id: null,
        npc_dialogue: "Hello!",
        required_lesson_ids: [],
        mini_game_id: null,
        assessment_id: null,
      })
    ).toThrow("game world");

    expect(() =>
      validateMiniGameBeforePublish({
        items: [{ prompt: "1/2", answer: "0.5" }],
      })
    ).toThrow("at least 2");

    expect(() =>
      validateAssessmentBeforePublish({
        questions: [],
      })
    ).toThrow("at least 1 question");
  });

  it("records a stable version snapshot when publishing a learning unit", async () => {
    mockSupabaseFrom.mockReturnValue({
      insert: () => ({
        select: () => ({
          single: async () => ({ data: { id: UNIT_ID }, error: null }),
        }),
      }),
    });

    const fd = new FormData();
    fd.set("title", "Fractions & Decimals");
    fd.set("summary", "Learn equivalent fractions and decimal conversions.");
    fd.set("subjectId", SUBJECT_ID);
    fd.set("gradeLevelId", GRADE_ID);
    fd.set("objectivesText", "Compare fractions\nConvert to decimals");
    fd.set("status", "published");

    const res = await saveLearningUnitAction(fd);
    expect(res.ok).toBe(true);
    expect(mockRecordContentVersionSnapshot).toHaveBeenCalledWith(
      "unit",
      UNIT_ID,
      1,
      expect.objectContaining({ title: "Fractions & Decimals" }),
      TEACHER_A
    );
  });

  it("validates educational file uploads by MIME type, extension, and size", () => {
    expect(
      validateEducationalUpload({
        name: "diagram.png",
        type: "image/png",
        size: 1024 * 500,
      })
    ).toEqual({ safeExtension: "png" });

    expect(() =>
      validateEducationalUpload({
        name: "script.exe",
        type: "application/x-msdownload",
        size: 1024,
      })
    ).toThrow("Unsupported file type");

    expect(() =>
      validateEducationalUpload({
        name: "huge.pdf",
        type: "application/pdf",
        size: 10 * 1024 * 1024,
      })
    ).toThrow("at most 5 MB");

    // Magic-byte spoofing check: HTML renamed to evil.png fails PNG signature check
    expect(() =>
      assertMagicBytesMatchMime(
        new Uint8Array([0x3c, 0x73, 0x63, 0x72]), // "<scr"
        "image/png"
      )
    ).toThrow("valid PNG signature");
    expect(() =>
      assertMagicBytesMatchMime(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
        "image/png"
      )
    ).not.toThrow();

    // Unsafe URL protocol (XSS vector) rejected in lesson resources
    expect(
      lessonCmsSchema.safeParse({
        moduleId: UNIT_ID,
        title: "Safe URL Test",
        bodyMarkdown: "Lesson content with safe check.",
        resourceUrls: ["javascript:alert(1)"],
      }).success
    ).toBe(false);
    expect(
      lessonCmsSchema.safeParse({
        moduleId: UNIT_ID,
        title: "Safe URL Test",
        bodyMarkdown: "Lesson content with safe check.",
        resourceUrls: ["https://example.org/fractions.pdf"],
      }).success
    ).toBe(true);
  });

  it("never leaks unpublished assessments or correct answers to students", async () => {
    mockFetchAssessmentCmsById.mockResolvedValue({
      id: ASSESS_ID,
      title: "Draft Quiz",
      status: "draft",
      version: 1,
      questions: [],
    });

    await expect(
      getStudentAssessmentForAttempt("student", ASSESS_ID)
    ).rejects.toThrow("Unpublished");

    mockFetchAssessmentCmsById.mockResolvedValue({
      id: ASSESS_ID,
      title: "Published Quiz",
      instructions: "Pick the best answer.",
      passing_score: 70,
      status: "published",
      version: 2,
      questions: [
        {
          id: "q1",
          assessment_id: ASSESS_ID,
          prompt: "What is 1/2 as a decimal?",
          options_json: ["0.25", "0.5", "0.75"],
          correct_option_index: 1,
          points: 1,
          order_index: 1,
          explanation: "1 divided by 2 equals 0.5.",
        },
      ],
    });

    const studentView = await getStudentAssessmentForAttempt(
      "student",
      ASSESS_ID
    );
    expect(studentView.version).toBe(2);
    expect(studentView.questions[0]).toEqual({
      id: "q1",
      prompt: "What is 1/2 as a decimal?",
      choices: ["0.25", "0.5", "0.75"],
      points: 1,
      order_index: 1,
    });
    expect("correct_option_index" in studentView.questions[0]!).toBe(false);
    expect("explanation" in studentView.questions[0]!).toBe(false);

    const sanitized = sanitizeQuestionsForStudent([
      {
        id: "q2",
        assessment_id: ASSESS_ID,
        prompt: "Test",
        options_json: ["A", "B"],
        correct_option_index: 0,
        points: 2,
        order_index: 1,
        explanation: "Secret",
      },
    ]);
    expect("correct_option_index" in sanitized[0]!).toBe(false);
  });
});
