"use server";

import { revalidatePath } from "next/cache";
import {
  AppError,
  errResult,
  okResult,
  type ActionResult,
} from "@/shared/errors/app-error";
import { getCurrentSession } from "@/modules/authentication/auth";
import { recordSecurityEvent } from "@/modules/system-security/service";
import {
  completeQuestLessonStep,
  completeQuestMiniGameStep,
  interactWithQuestMentor,
  submitQuestAssessmentStep,
  verifyAndCompleteQuest,
} from "./service";
import type {
  QuestAssessmentAttemptResult,
  QuestCompletionOutcome,
} from "./types";

function revalidateStudentPaths(worldId?: string | null) {
  revalidatePath("/student/home");
  revalidatePath("/student/worlds");
  revalidatePath("/student/progress");
  revalidatePath("/student/progress/assessments");
  revalidatePath("/student/progress/achievements");
  if (worldId) {
    revalidatePath(`/student/worlds/${worldId}`);
    revalidatePath(`/student/play/${worldId}`);
  }
}

async function requireStudent() {
  const session = await getCurrentSession();
  if (!session) {
    throw new AppError("UNAUTHORIZED", "Session expired. Please sign in again.");
  }
  return session;
}

export async function interactWithMentorAction(
  questId: string,
  worldId?: string | null
): Promise<
  ActionResult<{
    state: "in_progress" | "completed";
    questCompletion: QuestCompletionOutcome | null;
  }>
> {
  try {
    const session = await requireStudent();
    const res = await interactWithQuestMentor(
      session.userId,
      session.profile.role,
      { questId }
    );
    revalidateStudentPaths(worldId);
    return okResult(res);
  } catch (error) {
    return errResult(error);
  }
}

export async function completeQuestLessonAction(
  questId: string,
  lessonId: string,
  worldId?: string | null
): Promise<
  ActionResult<{
    lessonId: string;
    questCompletion: QuestCompletionOutcome | null;
  }>
> {
  try {
    const session = await requireStudent();
    const res = await completeQuestLessonStep(
      session.userId,
      session.profile.role,
      { questId, lessonId }
    );
    revalidateStudentPaths(worldId);
    return okResult(res);
  } catch (error) {
    return errResult(error);
  }
}

export async function completeQuestMiniGameAction(
  questId: string,
  miniGameId: string,
  submission: Record<string, unknown>,
  worldId?: string | null
): Promise<
  ActionResult<{
    completed: boolean;
    scorePercent: number;
    questCompletion: QuestCompletionOutcome | null;
  }>
> {
  try {
    const session = await requireStudent();
    const res = await completeQuestMiniGameStep(
      session.userId,
      session.profile.role,
      { questId, miniGameId, submission }
    );
    revalidateStudentPaths(worldId);
    return okResult(res);
  } catch (error) {
    return errResult(error);
  }
}

export async function submitQuestAssessmentAction(
  questId: string,
  assessmentId: string,
  answers: number[],
  worldId?: string | null
): Promise<ActionResult<QuestAssessmentAttemptResult>> {
  try {
    const session = await requireStudent();
    const res = await submitQuestAssessmentStep(
      session.userId,
      session.profile.role,
      { questId, assessmentId, answers }
    );

    if (res.questCompletion?.completed && !res.questCompletion.alreadyCompleted) {
      await recordSecurityEvent({
        actorId: session.userId,
        action: "STUDENT_QUEST_COMPLETED",
        resourceType: "quest",
        resourceId: questId,
        metadata: {
          xpAwarded: res.questCompletion.xpAwarded,
          unlockedQuestIds: res.questCompletion.unlockedQuestIds,
        },
      });
    }

    revalidateStudentPaths(worldId);
    return okResult(res);
  } catch (error) {
    return errResult(error);
  }
}

export async function finalizeQuestCompletionAction(
  questId: string,
  worldId?: string | null
): Promise<ActionResult<QuestCompletionOutcome>> {
  try {
    const session = await requireStudent();
    const outcome = await verifyAndCompleteQuest(
      session.userId,
      session.profile.role,
      questId
    );

    if (outcome.completed && !outcome.alreadyCompleted) {
      await recordSecurityEvent({
        actorId: session.userId,
        action: "STUDENT_QUEST_COMPLETED",
        resourceType: "quest",
        resourceId: questId,
        metadata: {
          xpAwarded: outcome.xpAwarded,
          unlockedQuestIds: outcome.unlockedQuestIds,
        },
      });
    }

    revalidateStudentPaths(worldId);
    return okResult(outcome);
  } catch (error) {
    return errResult(error);
  }
}
