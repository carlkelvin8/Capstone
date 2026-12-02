import { z } from "zod";

export const createQuestSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(500),
  classroomId: z.string().uuid().nullable().optional(),
  learningModuleId: z.string().uuid().nullable().optional(),
  gameMapId: z.string().uuid().nullable().optional(),
  npcIdentifier: z.string().trim().min(1).max(60).default("guide_npc"),
  npcName: z.string().trim().min(2).max(80).default("World Mentor"),
  npcDialogue: z.string().trim().max(500).optional().default(""),
  npcCompletionDialogue: z.string().trim().max(500).optional().default(""),
  instructions: z.string().trim().max(500).optional().default(""),
  learningObjectives: z.array(z.string().trim().min(2)).default([]),
  prerequisiteQuestId: z.string().uuid().nullable().optional(),
  requiredLessonIds: z.array(z.string().uuid()).default([]),
  miniGameId: z.string().uuid().nullable().optional(),
  assessmentId: z.string().uuid().nullable().optional(),
  badgeId: z.string().uuid().nullable().optional(),
  xpReward: z.number().int().min(0).max(5000).default(100),
  status: z.enum(["draft", "published", "archived"]).default("draft"),
});

export const interactMentorSchema = z.object({
  questId: z.string().uuid("Invalid quest identifier."),
});

export const completeLessonStepSchema = z.object({
  questId: z.string().uuid("Invalid quest identifier."),
  lessonId: z.string().uuid("Invalid lesson identifier."),
});

export const completeMiniGameStepSchema = z.object({
  questId: z.string().uuid("Invalid quest identifier."),
  miniGameId: z.string().uuid("Invalid mini-game identifier."),
  submission: z.record(z.string(), z.unknown()),
});

export const submitQuestAssessmentStepSchema = z.object({
  questId: z.string().uuid("Invalid quest identifier."),
  assessmentId: z.string().uuid("Invalid assessment identifier."),
  answers: z.array(z.number().int().min(0)).min(1),
});

export const verifyQuestCompletionSchema = z.object({
  questId: z.string().uuid("Invalid quest identifier."),
});

export type CreateQuestInput = z.infer<typeof createQuestSchema>;
export type InteractMentorInput = z.infer<typeof interactMentorSchema>;
export type CompleteLessonStepInput = z.infer<typeof completeLessonStepSchema>;
export type CompleteMiniGameStepInput = z.infer<typeof completeMiniGameStepSchema>;
export type SubmitQuestAssessmentStepInput = z.infer<
  typeof submitQuestAssessmentStepSchema
>;
