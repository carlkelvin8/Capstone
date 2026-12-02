import { z } from "zod";

export const bossCharacterSchema = z.object({
  id: z.string().uuid().optional(),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, or hyphens."),
  name: z.string().trim().min(2, "Boss name is required.").max(80),
  description: z.string().trim().min(10, "Description must be at least 10 characters.").max(500),
  subjectId: z.string().uuid().nullable().optional(),
  gameMapId: z.string().uuid().nullable().optional(),
  portraitAsset: z
    .string()
    .trim()
    .refine(
      (v) => v.startsWith("/game/assets/"),
      "Select a valid portrait asset path under /game/assets/."
    ),
  gameplayAsset: z
    .string()
    .trim()
    .refine(
      (v) => v.startsWith("/game/assets/"),
      "Select a valid gameplay sprite path under /game/assets/."
    ),
  visualEffectType: z.enum([
    "blue_math_energy",
    "nature_leaf_energy",
    "purple_arcane_letters",
  ]),
  defaultVisualHealth: z.coerce.number().int().min(10).max(1000).default(100),
  isActive: z.boolean().default(true),
});

export type BossCharacterInput = z.infer<typeof bossCharacterSchema>;
