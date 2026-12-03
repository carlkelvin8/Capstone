import {newBankPractice,bankPracticeConfig} from "@/modules/learning-content/question-bank";
import { isSupabaseConfigured } from "@/shared/config/env";
import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";
import { withPerKeyLock } from "@/modules/quest-engine/state-machine";
import { assertMiniGamePlayAccess } from "./auth";
import { getStudentLessonDetail } from "@/modules/learning-content/student-modules";
import {
  awardStandaloneMiniGameXpIdempotent,
  fetchAuthoritativeMiniGameById,
  insertVerifiedMiniGameAttempt,
  listMiniGames,
  type MiniGameRecord,
} from "./db";
import {
  getMiniGameTemplatePlugin,
  type AnyStudentMiniGamePayload,
  type CanonicalTemplateSlug,
} from "./registry";
import {
  submitMiniGameAttemptSchema,
  type SubmitMiniGameAttemptInput,
} from "./schemas";
import type { MiniGameEvaluationResult } from "./templates/multiple-choice/evaluator";

export interface StudentMiniGameSession {
  id: string;
  title: string;
  instructions: string | null;
  passingScore: number;
  xpReward: number;
  lessonId: string | null;
  templateSlug: CanonicalTemplateSlug;
  templateLabel: string;
  version: number;
  payload: AnyStudentMiniGamePayload;
}

export interface SubmittedMiniGameOutcome {
  evaluation: MiniGameEvaluationResult;
  xpAwarded: number;
}

export async function getAvailableMiniGames(
  role: UserRole | null
): Promise<MiniGameRecord[]> {
  assertMiniGamePlayAccess(role);
  if (!isSupabaseConfigured()) {
    return [];
  }
  return listMiniGames();
}

export async function getAuthorizedMiniGameSession(
  actorId: string,
  role: UserRole | null,
  miniGameId: string
): Promise<StudentMiniGameSession> {
  assertMiniGamePlayAccess(role);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }

  const row = await fetchAuthoritativeMiniGameById(miniGameId);
  if (!row) {
    throw new AppError("NOT_FOUND", "Mini-game challenge not found.");
  }

  if (role === "student" && row.status !== "published") {
    throw new AppError(
      "FORBIDDEN",
      "Unpublished mini-games are not accessible to students."
    );
  }

  if (role === "teacher" && row.status !== "published" && row.created_by !== actorId) {
    throw new AppError(
      "FORBIDDEN",
      "You cannot access another teacher's unpublished mini-game."
    );
  }

  const plugin = getMiniGameTemplatePlugin(row.game_type);
  if (role === "student" && row.lesson_id) await getStudentLessonDetail(actorId, row.lesson_id);
  const practice = await newBankPractice(actorId,row.id,row.created_by,row.config_json);
  const payload = {...plugin.buildStudentPayload(practice.config, row.game_type),practiceSessionId:practice.practiceSessionId};

  return {
    id: row.id,
    title: row.title,
    instructions: row.instructions,
    passingScore: row.passing_score ?? 70,
    xpReward: row.xp_reward ?? 25,
    lessonId: row.lesson_id,
    templateSlug: plugin.slug,
    templateLabel: plugin.label,
    version: row.version,
    payload,
  };
}

export async function submitAndVerifyMiniGameAttempt(
  studentId: string,
  role: UserRole | null,
  rawInput: SubmitMiniGameAttemptInput
): Promise<SubmittedMiniGameOutcome> {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "student") {
    throw new AppError(
      "FORBIDDEN",
      "Only students can record verified mini-game attempts."
    );
  }
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }

  const input = submitMiniGameAttemptSchema.parse(rawInput);

  return withPerKeyLock(`minigame:${studentId}:${input.miniGameId}`, async () => {
    const row = await fetchAuthoritativeMiniGameById(input.miniGameId);
    if (!row) {
      throw new AppError("NOT_FOUND", "Mini-game challenge not found.");
    }
    if (row.status !== "published") {
      throw new AppError(
        "FORBIDDEN",
        "Unpublished mini-games cannot accept submissions."
      );
    }

    const passingScore = row.passing_score ?? 70;
    if (row.lesson_id) await getStudentLessonDetail(studentId, row.lesson_id);
    const plugin = getMiniGameTemplatePlugin(row.game_type);
    const verifiedConfig = await bankPracticeConfig(studentId,row.id,row.config_json,input.submission);
    const evaluation = plugin.evaluateSubmission(
      verifiedConfig,
      input.submission,
      passingScore,
      row.game_type
    );

    await insertVerifiedMiniGameAttempt({
      studentId,
      questId: input.questId ?? null,
      miniGameId: row.id,
      version: row.version,
      answersJson: input.submission,
      scorePercent: evaluation.scorePercent,
      completed: evaluation.passed,
    });

    // Standalone XP is awarded idempotently only when NOT part of a quest
    // (quest rewards are handled by Quest Engine's atomic completion transaction)
    let xpAwarded = 0;
    if (evaluation.passed && !input.questId) {
      xpAwarded = await awardStandaloneMiniGameXpIdempotent({
        studentId,
        miniGameId: row.id,
        xpReward: row.xp_reward ?? 25,
      });
    }

    return { evaluation, xpAwarded };
  });
}
