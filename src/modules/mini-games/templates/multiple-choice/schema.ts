import { z } from "zod";

export const multipleChoiceQuestionSchema = z
  .object({
    id: z.string().min(1),
    prompt: z.string().trim().min(2, "Question prompt is required."),
    options: z
      .array(z.string().trim().min(1))
      .min(2, "Provide at least 2 answer options.")
      .max(6),
    correctIndex: z.coerce.number().int().min(0),
    feedback: z.string().trim().max(400).optional().default(""),
  })
  .refine((q) => q.correctIndex < q.options.length, {
    message: "Correct option index must refer to an existing choice.",
    path: ["correctIndex"],
  });

export const multipleChoiceConfigSchema = z.object({
  questions: z
    .array(multipleChoiceQuestionSchema)
    .min(1, "Configure at least 1 multiple-choice question."),
});

export const multipleChoiceSubmissionSchema = z.object({
  template: z.literal("multiple_choice"),
  answers: z.record(z.string(), z.number().int().min(0)),
});

export type MultipleChoiceConfig = z.infer<typeof multipleChoiceConfigSchema>;
export type MultipleChoiceSubmission = z.infer<
  typeof multipleChoiceSubmissionSchema
>;

export interface MultipleChoiceStudentPayload {
  template: "multiple_choice";
  questions: Array<{
    id: string;
    prompt: string;
    options: string[];
  }>;
}

export function normalizeMultipleChoiceConfig(
  raw: Record<string, unknown>
): MultipleChoiceConfig {
  const direct = multipleChoiceConfigSchema.safeParse(raw);
  if (direct.success) return direct.data;

  // Backwards-compatible adapter for simple { items: [{ prompt, answer }] } configs
  const rawItems = Array.isArray(raw.items)
    ? (raw.items as Array<{ prompt?: string; answer?: string }>)
    : [];
  const validItems = rawItems.filter((i) => i?.prompt && i?.answer);
  const allAnswers = Array.from(new Set(validItems.map((i) => i.answer!)));

  const questions = validItems.map((item, idx) => {
    const distractors = allAnswers.filter((a) => a !== item.answer).slice(0, 3);
    const options = [
      item.answer!,
      ...(distractors.length > 0 ? distractors : ["None of the above"]),
    ];
    return {
      id: `mc-${idx + 1}`,
      prompt: item.prompt!,
      options,
      correctIndex: 0,
      feedback: "",
    };
  });

  return multipleChoiceConfigSchema.parse({ questions });
}
