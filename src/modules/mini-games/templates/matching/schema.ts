import { z } from "zod";

export const matchingPairSchema = z.object({
  id: z.string().min(1),
  leftLabel: z.string().trim().min(1, "Term or concept is required."),
  leftImageUrl: z.string().trim().optional().default(""),
  rightLabel: z.string().trim().min(1, "Matching definition or concept is required."),
  feedback: z.string().trim().max(400).optional().default(""),
});

export const matchingConfigSchema = z.object({
  pairs: z
    .array(matchingPairSchema)
    .min(2, "Configure at least 2 matching pairs."),
});

export const matchingSubmissionSchema = z.object({
  template: z.literal("matching"),
  matches: z.record(z.string(), z.string().trim().min(1)),
});

export type MatchingConfig = z.infer<typeof matchingConfigSchema>;
export type MatchingSubmission = z.infer<typeof matchingSubmissionSchema>;

export interface MatchingStudentPayload {
  template: "matching";
  leftItems: Array<{
    id: string;
    label: string;
    imageUrl: string | null;
  }>;
  rightOptions: string[];
}

export function normalizeMatchingConfig(
  raw: Record<string, unknown>
): MatchingConfig {
  const direct = matchingConfigSchema.safeParse(raw);
  if (direct.success) return direct.data;

  const rawItems = Array.isArray(raw.items)
    ? (raw.items as Array<{
        prompt?: string;
        answer?: string;
        imageUrl?: string;
        feedback?: string;
      }>)
    : [];

  const pairs = rawItems
    .filter((i) => i?.prompt && i?.answer)
    .map((item, idx) => ({
      id: `pair-${idx + 1}`,
      leftLabel: item.prompt!,
      leftImageUrl: item.imageUrl ?? "",
      rightLabel: item.answer!,
      feedback: item.feedback ?? "",
    }));

  return matchingConfigSchema.parse({ pairs });
}
