import type { MiniGameType } from "@/shared/supabase/types";
import {
  buildMatchingStudentPayload,
  evaluateMatchingSubmission,
} from "./templates/matching/evaluator";
import {
  normalizeMatchingConfig,
  type MatchingStudentPayload,
  type MatchingSubmission,
} from "./templates/matching/schema";
import {
  buildMultipleChoiceStudentPayload,
  evaluateMultipleChoiceSubmission,
  type MiniGameEvaluationResult,
} from "./templates/multiple-choice/evaluator";
import {
  normalizeMultipleChoiceConfig,
  type MultipleChoiceStudentPayload,
  type MultipleChoiceSubmission,
} from "./templates/multiple-choice/schema";
import {
  buildSortingStudentPayload,
  evaluateSortingSubmission,
} from "./templates/sorting/evaluator";
import {
  normalizeSortingConfig,
  type SortingStudentPayload,
  type SortingSubmission,
} from "./templates/sorting/schema";

export type CanonicalTemplateSlug = "multiple_choice" | "matching" | "sorting";

export type AnyStudentMiniGamePayload = (
  | MultipleChoiceStudentPayload
  | MatchingStudentPayload
  | SortingStudentPayload) & {practiceSessionId?: string};

export type AnyMiniGameSubmission = (
  | MultipleChoiceSubmission
  | MatchingSubmission
  | SortingSubmission) & {_practiceSessionId?: string};

export interface MiniGameTemplatePlugin {
  slug: CanonicalTemplateSlug;
  label: string;
  buildStudentPayload: (
    rawConfig: Record<string, unknown>,
    rawGameType?: MiniGameType
  ) => AnyStudentMiniGamePayload;
  evaluateSubmission: (
    rawConfig: Record<string, unknown>,
    rawSubmission: unknown,
    passingScore: number,
    rawGameType?: MiniGameType
  ) => MiniGameEvaluationResult;
}

const templateRegistry = new Map<CanonicalTemplateSlug, MiniGameTemplatePlugin>();

export function registerMiniGameTemplate(plugin: MiniGameTemplatePlugin): void {
  templateRegistry.set(plugin.slug, plugin);
}

export function resolveCanonicalTemplateSlug(
  gameType: MiniGameType
): CanonicalTemplateSlug {
  switch (gameType) {
    case "multiple_choice":
    case "quiz_battle":
      return "multiple_choice";
    case "matching":
      return "matching";
    case "sorting":
    case "sequencing":
      return "sorting";
  }
}

export function getMiniGameTemplatePlugin(
  gameType: MiniGameType
): MiniGameTemplatePlugin {
  const slug = resolveCanonicalTemplateSlug(gameType);
  const plugin = templateRegistry.get(slug);
  if (!plugin) {
    throw new Error(`No mini-game template registered for ${slug}`);
  }
  return plugin;
}

// Register initial 3 independent templates
registerMiniGameTemplate({
  slug: "multiple_choice",
  label: "Multiple Choice Challenge",
  buildStudentPayload: (rawConfig) =>
    buildMultipleChoiceStudentPayload(normalizeMultipleChoiceConfig(rawConfig)),
  evaluateSubmission: (rawConfig, rawSubmission, passingScore) =>
    evaluateMultipleChoiceSubmission(
      normalizeMultipleChoiceConfig(rawConfig),
      rawSubmission,
      passingScore
    ),
});

registerMiniGameTemplate({
  slug: "matching",
  label: "Matching Challenge",
  buildStudentPayload: (rawConfig) =>
    buildMatchingStudentPayload(normalizeMatchingConfig(rawConfig)),
  evaluateSubmission: (rawConfig, rawSubmission, passingScore) =>
    evaluateMatchingSubmission(
      normalizeMatchingConfig(rawConfig),
      rawSubmission,
      passingScore
    ),
});

registerMiniGameTemplate({
  slug: "sorting",
  label: "Sorting Challenge",
  buildStudentPayload: (rawConfig, rawGameType) =>
    buildSortingStudentPayload(
      normalizeSortingConfig(
        rawConfig,
        rawGameType === "sequencing" ? "sequence" : undefined
      )
    ),
  evaluateSubmission: (rawConfig, rawSubmission, passingScore, rawGameType) =>
    evaluateSortingSubmission(
      normalizeSortingConfig(
        rawConfig,
        rawGameType === "sequencing" ? "sequence" : undefined
      ),
      rawSubmission,
      passingScore
    ),
});
