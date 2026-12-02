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
import { GAMIFICATION_ROUTES } from "./routes";
import {
  grantVerifiedMilestoneReward,
  saveAdminConfigurableBadge,
  saveAdminLevelThreshold,
  updateAdminGamificationLimits,
} from "./service";

async function requireStaffOrAdminSession() {
  const session = await getCurrentSession();
  if (!session) {
    throw new AppError("UNAUTHORIZED", "Session expired. Please sign in again.");
  }
  return session;
}

export async function updateGamificationLimitsAction(
  formData: FormData
): Promise<ActionResult<{ updated: boolean }>> {
  try {
    const session = await requireStaffOrAdminSession();
    const limits = await updateAdminGamificationLimits(
      session.userId,
      session.profile.role,
      {
        maxQuestXp: Number(formData.get("maxQuestXp")),
        maxMiniGameXp: Number(formData.get("maxMiniGameXp")),
        maxAssessmentXp: Number(formData.get("maxAssessmentXp")),
        maxMilestoneXp: Number(formData.get("maxMilestoneXp")),
      }
    );

    await recordSecurityEvent({
      actorId: session.userId,
      action: "GAMIFICATION_LIMITS_UPDATED",
      resourceType: "gamification_settings",
      resourceId: "1",
      metadata: limits as unknown as Record<string, unknown>,
    });

    revalidatePath(GAMIFICATION_ROUTES.adminConfig);
    return okResult({ updated: true });
  } catch (error) {
    return errResult(error);
  }
}

export async function saveLevelThresholdAction(
  formData: FormData
): Promise<ActionResult<{ saved: boolean }>> {
  try {
    const session = await requireStaffOrAdminSession();
    const saved = await saveAdminLevelThreshold(session.profile.role, {
      level: Number(formData.get("level")),
      title: String(formData.get("title") ?? ""),
      minXp: Number(formData.get("minXp")),
    });

    await recordSecurityEvent({
      actorId: session.userId,
      action: "GAMIFICATION_LEVEL_THRESHOLD_SAVED",
      resourceType: "gamification_level_thresholds",
      resourceId: String(saved.level),
      metadata: saved as unknown as Record<string, unknown>,
    });

    revalidatePath(GAMIFICATION_ROUTES.adminConfig);
    return okResult({ saved: true });
  } catch (error) {
    return errResult(error);
  }
}

export async function saveConfigurableBadgeAction(
  formData: FormData
): Promise<ActionResult<{ saved: boolean }>> {
  try {
    const session = await requireStaffOrAdminSession();
    await saveAdminConfigurableBadge(session.profile.role, {
      id: formData.get("id")?.toString() || undefined,
      code: String(formData.get("code") ?? "").toUpperCase(),
      name: String(formData.get("name") ?? ""),
      description: String(formData.get("description") ?? ""),
      triggerType: (formData.get("triggerType")?.toString() ??
        "xp_threshold") as
        | "xp_threshold"
        | "quests_completed"
        | "assessments_passed"
        | "challenges_completed"
        | "manual_quest",
      triggerThreshold: Number(formData.get("triggerThreshold") ?? 0),
      isActive: formData.get("isActive") === "on",
    });

    await recordSecurityEvent({
      actorId: session.userId,
      action: "GAMIFICATION_BADGE_SAVED",
      resourceType: "badges",
      resourceId: String(formData.get("code") ?? ""),
      metadata: {},
    });

    revalidatePath(GAMIFICATION_ROUTES.adminConfig);
    revalidatePath("/student/progress/achievements");
    return okResult({ saved: true });
  } catch (error) {
    return errResult(error);
  }
}

export async function grantMilestoneRewardAction(
  formData: FormData
): Promise<ActionResult<{ xpAwarded: number }>> {
  try {
    const session = await requireStaffOrAdminSession();
    const res = await grantVerifiedMilestoneReward(
      session.userId,
      session.profile.role,
      {
        studentId: String(formData.get("studentId") ?? ""),
        sourceType: "milestone",
        sourceId: formData.get("sourceId")?.toString() || null,
        xpDelta: Number(formData.get("xpDelta")),
        idempotencyKey: String(formData.get("idempotencyKey") ?? ""),
        reason: String(formData.get("reason") ?? ""),
      }
    );

    revalidatePath("/student/progress");
    revalidatePath("/student/progress/achievements");
    return okResult({ xpAwarded: res.xpAwarded });
  } catch (error) {
    return errResult(error);
  }
}
