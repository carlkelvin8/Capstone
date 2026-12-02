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
import { recordSecurityEvent } from "@/modules/system-security/service";
import { ASSESSMENTS_ROUTES } from "./routes";
import {
  startOrResumeAssessmentSession,
  submitAssessmentQuestionAnswer,
} from "./service";
import type {
  AnswerSubmissionResponse,
  StudentAssessmentSessionView,
} from "./types";

export interface SubmitBossQuestionActionData extends AnswerSubmissionResponse {
  questCompletion: QuestCompletionOutcome | null;
}

export async function startAssessmentSessionAction(params: {
  assessmentId: string;
  questId?: string | null;
  forceNewAttempt?: boolean;
}): Promise<ActionResult<StudentAssessmentSessionView>> {
  try {
    const session = await getCurrentSession();
    if (!session) {
      throw new AppError(
        "UNAUTHORIZED",
        "Session expired. Please sign in again."
      );
    }

    const view = await startOrResumeAssessmentSession(
      session.userId,
      session.profile.role,
      {
        assessmentId: params.assessmentId,
        questId: params.questId ?? null,
        forceNewAttempt: params.forceNewAttempt ?? false,
      }
    );

    return okResult(view);
  } catch (error) {
    return errResult(error);
  }
}

export async function submitBossQuestionAnswerAction(params: {
  sessionId: string;
  questionId: string;
  selectedIndex: number;
  questId?: string | null;
  worldId?: string | null;
}): Promise<ActionResult<SubmitBossQuestionActionData>> {
  try {
    const session = await getCurrentSession();
    if (!session) {
      throw new AppError(
        "UNAUTHORIZED",
        "Session expired. Please sign in again."
      );
    }

    const res = await submitAssessmentQuestionAnswer(
      session.userId,
      session.profile.role,
      {
        sessionId: params.sessionId,
        questionId: params.questionId,
        selectedIndex: params.selectedIndex,
      }
    );

    let questCompletion: QuestCompletionOutcome | null = null;
    if (
      res.isSessionComplete &&
      res.finalSummary?.passed &&
      params.questId
    ) {
      try {
        questCompletion = await verifyAndCompleteQuest(
          session.userId,
          session.profile.role,
          params.questId
        );
        if (questCompletion.completed && !questCompletion.alreadyCompleted) {
          await recordSecurityEvent({
            actorId: session.userId,
            action: "STUDENT_QUEST_COMPLETED",
            resourceType: "quest",
            resourceId: params.questId,
            metadata: {
              xpAwarded: questCompletion.xpAwarded,
              unlockedQuestIds: questCompletion.unlockedQuestIds,
            },
          });
        }
      } catch {
        // Quest still has remaining steps (e.g., lesson or mini-game pending)
        questCompletion = null;
      }
    }

    if (res.isSessionComplete) {
      revalidatePath(ASSESSMENTS_ROUTES.studentIndex);
      revalidatePath(ASSESSMENTS_ROUTES.studentHistory);
      revalidatePath("/student/home");
      revalidatePath("/student/progress");
      if (params.worldId) {
        revalidatePath(`/student/worlds/${params.worldId}`);
        revalidatePath(`/student/play/${params.worldId}`);
      }
    }

    return okResult({
      ...res,
      questCompletion,
    });
  } catch (error) {
    return errResult(error);
  }
}
