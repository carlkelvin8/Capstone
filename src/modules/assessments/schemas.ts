import { z } from "zod";

export const createAssessmentSchema = z.object({
  title: z.string().trim().min(3).max(120),
  assessmentType: z.enum(["diagnostic", "formative", "summative"]),
  passingScore: z.number().int().min(0).max(100).default(70),
});

export const submitAssessmentSchema = z.object({
  assessmentId: z.string().uuid(),
  answers: z.array(z.number().int().min(0)),
});

export const startAssessmentSessionSchema = z.object({
  assessmentId: z.string().uuid("Invalid assessment identifier."),
  questId: z.string().uuid().nullable().optional(),
  forceNewAttempt: z.boolean().optional().default(false),
});

export const submitSessionQuestionSchema = z.object({
  sessionId: z.string().uuid("Invalid session identifier."),
  questionId: z.string().min(1, "Question identifier is required."),
  selectedIndex: z.number().int().min(0),
});

export type CreateAssessmentInput = z.infer<typeof createAssessmentSchema>;
export type SubmitAssessmentInput = z.infer<typeof submitAssessmentSchema>;
export type StartAssessmentSessionInput = z.input<
  typeof startAssessmentSessionSchema
>;
export type SubmitSessionQuestionInput = z.infer<
  typeof submitSessionQuestionSchema
>;
