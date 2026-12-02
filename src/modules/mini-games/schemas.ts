import { z } from "zod";

export const createMiniGameSchema = z.object({
  title: z.string().trim().min(3).max(120),
  gameType: z.enum([
    "multiple_choice",
    "matching",
    "sorting",
    "sequencing",
    "quiz_battle",
  ]),
  lessonId: z.string().uuid().nullable().optional(),
  passingScore: z.coerce.number().int().min(0).max(100).default(70),
  xpReward: z.coerce.number().int().min(0).max(500).default(25),
  configJson: z.record(z.unknown()).default({}),
});

export const submitMiniGameAttemptSchema = z.object({
  miniGameId: z.string().uuid("Invalid mini-game identifier."),
  questId: z.string().uuid().nullable().optional(),
  submission: z.record(z.unknown()),
});

export type CreateMiniGameInput = z.infer<typeof createMiniGameSchema>;
export type SubmitMiniGameAttemptInput = z.infer<
  typeof submitMiniGameAttemptSchema
>;
