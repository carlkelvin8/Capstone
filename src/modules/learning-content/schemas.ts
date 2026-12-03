import { z } from "zod";
import { isLessonResourceUrl } from "./media-validation";

export const contentStatusSchema = z.enum(["draft", "published", "archived"]);

export const cmsFilterSchema = z.object({
  q: z.string().trim().max(100).optional().default(""),
  status: z
    .enum(["all", "draft", "published", "archived"])
    .optional()
    .default("all"),
});

export const learningUnitSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters.").max(120),
  summary: z.string().trim().min(10, "Summary must be at least 10 characters.").max(600),
  subjectId: z.string().uuid("Select a valid subject."),
  gradeLevelId: z.string().uuid("Select a valid grade level."),
  gameMapId: z.string().uuid().nullable().optional(),
  objectives: z.array(z.string().trim().min(2)).default([]),
  status: contentStatusSchema.default("draft"),
});

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export const lessonCmsSchema = z.object({
  moduleId: z.string().uuid("Select a parent learning unit."),
  title: z.string().trim().min(3, "Title must be at least 3 characters.").max(120),
  instructions: z.string().trim().max(500).optional().default(""),
  bodyMarkdown: z.string().trim().min(10, "Lesson content must be at least 10 characters."),
  orderIndex: z.coerce.number().int().min(1).default(1),
  estimatedMinutes: z.coerce.number().int().min(1).max(180).default(10),
  imageUrl: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine(
      (val) => !val || val.startsWith("/") || isSafeHttpUrl(val),
      "Image URL must use http(s) or a safe relative path."
    ),
  resourceUrls: z
    .array(
      z
        .string()
        .trim()
        .refine(isLessonResourceUrl, "Use an uploaded attachment or an http(s) resource URL.")
    )
    .max(30)
    .default([]),
  status: contentStatusSchema.default("draft"),
});

export const questCmsSchema = z.object({
  title: z.string().trim().min(3, "Quest title is required.").max(120),
  description: z.string().trim().min(10, "Description must be at least 10 characters.").max(500),
  learningModuleId: z.string().uuid().nullable().optional(),
  gameMapId: z.string().uuid().nullable().optional(),
  npcIdentifier: z.string().trim().min(1).max(60).optional().default("guide_npc"),
  npcName: z.string().trim().min(2).max(80).optional().default("World Mentor"),
  npcDialogue: z.string().trim().max(500).optional().default(""),
  npcCompletionDialogue: z.string().trim().max(500).optional().default(""),
  instructions: z.string().trim().max(500).optional().default(""),
  learningObjectives: z.array(z.string().trim().min(2)).default([]),
  prerequisiteQuestId: z.string().uuid().nullable().optional(),
  requiredLessonIds: z.array(z.string().uuid()).default([]),
  miniGameId: z.string().uuid().nullable().optional(),
  assessmentId: z.string().uuid().nullable().optional(),
  badgeId: z.string().uuid().nullable().optional(),
  xpReward: z.coerce.number().int().min(0).max(5000).default(100),
  status: contentStatusSchema.default("draft"),
});

export const miniGameItemSchema = z.object({
  prompt: z.string().trim().min(1),
  answer: z.string().trim().min(1),
});

export const miniGameCmsSchema = z.object({
  title: z.string().trim().min(3, "Title is required.").max(120),
  gameType: z.enum([
    "multiple_choice",
    "matching",
    "sorting",
    "sequencing",
    "quiz_battle",
  ]),
  lessonId: z.string().uuid().nullable().optional(),
  passingScore: z.coerce.number().int().min(0).max(100).default(70),
  xpReward: z.coerce.number().int().min(0).max(5000).default(25),
  instructions: z.string().trim().max(500).optional().default(""),
  sortingMode: z.enum(["sequence", "category"]).optional().default("category"),
  items: z.array(miniGameItemSchema).default([]),
  mcQuestions: z
    .array(
      z.object({
        prompt: z.string().trim().min(1),
        options: z.array(z.string().trim().min(1)).min(2),
        correctIndex: z.coerce.number().int().min(0),
        feedback: z.string().trim().optional().default(""),
      })
    )
    .default([]),
  status: contentStatusSchema.default("draft"),
});

export const assessmentQuestionCmsSchema = z.object({
  prompt: z.string().trim().min(3, "Question prompt is required."),
  questionType: z.enum(["multiple_choice", "true_false"]).default("multiple_choice"),
  choices: z.array(z.string().trim().min(1)).min(2).max(6),
  correctIndex: z.coerce.number().int().min(0),
  points: z.coerce.number().int().min(1).max(100).default(1),
  explanation: z.string().trim().max(500).optional().default(""),
});

export const assessmentCmsSchema = z.object({
  title: z.string().trim().min(3, "Assessment title is required.").max(120),
  assessmentType: z.enum(["diagnostic", "formative", "summative"]),
  passingScore: z.coerce.number().int().min(0).max(100).default(70),
  maxAttempts: z.coerce.number().int().min(1).max(20).default(3),
  xpReward: z.coerce.number().int().min(0).max(5000).default(50),
  showExplanations: z.boolean().default(true),
  bossCharacterId: z.string().uuid().nullable().optional().default(null),
  bossName: z
    .string()
    .trim()
    .min(2, "Boss name is required.")
    .max(80)
    .default("Knowledge Guardian"),
  bossMaxHp: z.coerce.number().int().min(10).max(1000).default(100),
  studentMaxHp: z.coerce.number().int().min(10).max(1000).default(100),
  instructions: z.string().trim().max(500).optional().default(""),
  questions: z.array(assessmentQuestionCmsSchema).default([]),
  status: contentStatusSchema.default("draft"),
});

export type ContentStatus = z.infer<typeof contentStatusSchema>;
export type CmsFilterInput = z.infer<typeof cmsFilterSchema>;
export type LearningUnitInput = z.infer<typeof learningUnitSchema>;
export type LessonCmsInput = z.infer<typeof lessonCmsSchema>;
export type QuestCmsInput = z.infer<typeof questCmsSchema>;
export type MiniGameCmsInput = z.infer<typeof miniGameCmsSchema>;
export type AssessmentCmsInput = z.infer<typeof assessmentCmsSchema>;
