import { z } from "zod";

export const awardXpSchema = z.object({
  studentId: z.string().uuid("Invalid student identifier."),
  sourceType: z.enum(["quest", "mini_game", "assessment", "milestone"]),
  sourceId: z.string().uuid().nullable().optional(),
  xpDelta: z.number().int().min(1).max(10000),
  idempotencyKey: z
    .string()
    .trim()
    .min(3, "Idempotency key is required.")
    .max(160),
  reason: z.string().trim().min(3, "Traceable learning reason is required.").max(240),
});

export const gamificationLimitsSchema = z.object({
  maxQuestXp: z.coerce.number().int().min(0).max(10000),
  maxMiniGameXp: z.coerce.number().int().min(0).max(10000),
  maxAssessmentXp: z.coerce.number().int().min(0).max(10000),
  maxMilestoneXp: z.coerce.number().int().min(0).max(10000),
});

export const levelThresholdSchema = z.object({
  level: z.coerce.number().int().min(1).max(100),
  title: z.string().trim().min(2, "Level title is required.").max(60),
  minXp: z.coerce.number().int().min(0).max(1000000),
});

export const badgeConfigSchema = z.object({
  id: z.string().uuid().optional(),
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[A-Z0-9_]+$/, "Code must be uppercase letters, numbers, or underscores."),
  name: z.string().trim().min(2, "Badge name is required.").max(80),
  description: z.string().trim().min(5, "Description is required.").max(300),
  triggerType: z.enum([
    "xp_threshold",
    "quests_completed",
    "assessments_passed",
    "challenges_completed",
    "manual_quest",
  ]),
  triggerThreshold: z.coerce.number().int().min(0).max(1000000).default(0),
  isActive: z.boolean().default(true),
});

export type AwardXpInput = z.infer<typeof awardXpSchema>;
export type GamificationLimitsInput = z.infer<typeof gamificationLimitsSchema>;
export type LevelThresholdInput = z.infer<typeof levelThresholdSchema>;
export type BadgeConfigInput = z.infer<typeof badgeConfigSchema>;
