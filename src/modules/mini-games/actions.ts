"use server";

import { revalidatePath } from "next/cache";
import {
  AppError,
  errResult,
  okResult,
  type ActionResult,
} from "@/shared/errors/app-error";
import { getCurrentSession } from "@/modules/authentication/auth";
import { verifyAndCompleteQuest } from "@/modules/quest-engine/service";
import type { QuestCompletionOutcome } from "@/modules/quest-engine/types";
import type { AnyMiniGameSubmission } from "./registry";
import { MINI_GAMES_ROUTES } from "./routes";
import {
  getAuthorizedMiniGameSession,
  submitAndVerifyMiniGameAttempt,
  type SubmittedMiniGameOutcome,
} from "./service";

export interface MiniGameActionResponse extends SubmittedMiniGameOutcome {
  questCompletion: QuestCompletionOutcome | null;
}

export async function submitMiniGameAttemptAction(params: {
  miniGameId: string;
  submission: AnyMiniGameSubmission;
  questId?: string | null;
  worldId?: string | null;
}): Promise<ActionResult<MiniGameActionResponse>> {
  try {
    const session = await getCurrentSession();
    if (!session) {
      throw new AppError(
        "UNAUTHORIZED",
        "Session expired. Please sign in again."
      );
    }

    const outcome = await submitAndVerifyMiniGameAttempt(
      session.userId,
      session.profile.role,
      {
        miniGameId: params.miniGameId,
        questId: params.questId ?? null,
        submission: params.submission as unknown as Record<string, unknown>,
      }
    );

    let questCompletion: QuestCompletionOutcome | null = null;
    if (outcome.evaluation.passed && params.questId) {
      try {
        questCompletion = await verifyAndCompleteQuest(
          session.userId,
          session.profile.role,
          params.questId
        );
      } catch {
        // Quest still has remaining steps (e.g., required assessment); safe to continue
        questCompletion = null;
      }
    }

    revalidatePath(MINI_GAMES_ROUTES.studentIndex);
    revalidatePath(MINI_GAMES_ROUTES.studentPlay(params.miniGameId));
    revalidatePath("/student/home");
    revalidatePath("/student/progress");
    if (params.worldId) {
      revalidatePath(`/student/worlds/${params.worldId}`);
      revalidatePath(`/student/play/${params.worldId}`);
    }

    return okResult({
      ...outcome,
      questCompletion,
    });
  } catch (error) {
    return errResult(error);
  }
}

export async function refreshPracticeAction(id: string) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      throw new AppError("UNAUTHORIZED", "Sign in first.");
    }
    const result = await getAuthorizedMiniGameSession(
      session.userId,
      session.profile.role,
      id
    );
    return okResult(result.payload);
  } catch (error) {
    return errResult(error);
  }
}
