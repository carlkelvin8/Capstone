import { z } from "zod";

export const sortingItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().min(1, "Item label is required."),
  target: z.string().trim().min(1, "Sequence order or category is required."),
  feedback: z.string().trim().max(400).optional().default(""),
});

export const sortingConfigSchema = z.object({
  mode: z.enum(["sequence", "category"]).default("category"),
  items: z
    .array(sortingItemSchema)
    .min(2, "Configure at least 2 sorting items."),
});

export const sortingSubmissionSchema = z.discriminatedUnion("mode", [
  z.object({
    template: z.literal("sorting"),
    mode: z.literal("sequence"),
    orderedIds: z.array(z.string().min(1)).min(2),
  }),
  z.object({
    template: z.literal("sorting"),
    mode: z.literal("category"),
    assignments: z.record(z.string(), z.string().trim().min(1)),
  }),
]);

export type SortingConfig = z.infer<typeof sortingConfigSchema>;
export type SortingSubmission = z.infer<typeof sortingSubmissionSchema>;

export interface SortingStudentPayload {
  template: "sorting";
  mode: "sequence" | "category";
  items: Array<{
    id: string;
    label: string;
  }>;
  categories: string[];
}

export function normalizeSortingConfig(
  raw: Record<string, unknown>,
  hintMode?: "sequence" | "category"
): SortingConfig {
  const direct = sortingConfigSchema.safeParse(raw);
  if (direct.success) return direct.data;

  const rawItems = Array.isArray(raw.items)
    ? (raw.items as Array<{
        prompt?: string;
        answer?: string;
        feedback?: string;
      }>)
    : [];

  const valid = rawItems.filter((i) => i?.prompt && i?.answer);
  const allNumeric =
    valid.length > 0 && valid.every((i) => /^\d+$/.test(i.answer!.trim()));
  const mode = hintMode ?? (allNumeric ? "sequence" : "category");

  const items = valid.map((item, idx) => ({
    id: `sort-${idx + 1}`,
    label: item.prompt!,
    target:
      mode === "sequence" && !/^\d+$/.test(item.answer!.trim())
        ? String(idx + 1)
        : item.answer!.trim(),
    feedback: item.feedback ?? "",
  }));

  return sortingConfigSchema.parse({ mode, items });
}
