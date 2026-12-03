"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { isSupabaseConfigured } from "@/shared/config/env";
import {
  AppError,
  errResult,
  okResult,
  type ActionResult,
} from "@/shared/errors/app-error";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import { getCurrentSession } from "@/modules/authentication/auth";
import { fetchBossCharacterById } from "@/modules/bosses/db";
import { assertTeacherRewardWithinLimit } from "@/modules/gamification/service";
import { recordSecurityEvent } from "@/modules/system-security/service";
import { assertContentAuthorAccess, assertContentOwnership } from "./auth";
import {
  fetchAssessmentCmsById,
  fetchLearningUnitById,
  fetchLessonById,
  fetchMiniGameCmsById,
  fetchQuestCmsById,
  recordContentVersionSnapshot,
} from "./db";
import {
  assertMagicBytesMatchMime,
  validateEducationalUpload,
} from "./file-validation";
import { LEARNING_CONTENT_ROUTES } from "./routes";
import {
  assessmentCmsSchema,
  learningUnitSchema,
  lessonCmsSchema,
  miniGameCmsSchema,
  questCmsSchema,
} from "./schemas";
import {
  validateAssessmentBeforePublish,
  validateLessonBeforePublish,
  validateMiniGameBeforePublish,
  validateQuestBeforePublish,
  validateUnitBeforePublish,
} from "./validation";

async function requireAuthor() {
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }
  const session = await getCurrentSession();
  assertContentAuthorAccess(session?.profile.role ?? null);
  return session!;
}

function revalidatePortalContentCaches() {
  revalidatePath("/student", "layout");
  revalidatePath("/teacher/overview");
  revalidatePath("/admin/overview");
  revalidatePath("/admin/content");
  revalidatePath("/teacher/content/units", "layout");
}

// --- Secure Educational File Upload ---

export async function uploadEducationalAssetAction(
  formData: FormData
): Promise<ActionResult<{ publicUrl: string }>> {
  try {
    const session = await requireAuthor();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new AppError("VALIDATION_ERROR", "Select a file to upload.");
    }

    const { safeExtension } = validateEducationalUpload({
      name: file.name,
      type: file.type,
      size: file.size,
    });

    const headerBuffer = await file.slice(0, 16).arrayBuffer();
    assertMagicBytesMatchMime(new Uint8Array(headerBuffer), file.type);

    const supabase = await createSupabaseServerClient();
    const storagePath = `${session.userId}/${randomUUID()}.${safeExtension}`;
    const { error } = await supabase.storage
      .from("educational-assets")
      .upload(storagePath, file, {
        contentType: file.type,
        upsert: false,
      });

    if (error) {
      throw new AppError(
        "DATABASE_ERROR",
        "Failed to upload educational asset. Ensure storage bucket 'educational-assets' exists."
      );
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from("educational-assets").getPublicUrl(storagePath);

    return okResult({ publicUrl });
  } catch (error) {
    return errResult(error);
  }
}

// --- Learning Units ---

export async function saveLearningUnitAction(
  formData: FormData
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAuthor();
    const id = formData.get("id")?.toString() || null;
    const rawObjectives = formData.get("objectivesText")?.toString() ?? "";
    const objectives = rawObjectives
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    const parsed = learningUnitSchema.safeParse({
      title: formData.get("title"),
      summary: formData.get("summary"),
      subjectId: formData.get("subjectId"),
      gradeLevelId: formData.get("gradeLevelId"),
      gameMapId: formData.get("gameMapId")?.toString() || null,
      objectives,
      status: formData.get("status") ?? "draft",
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid learning unit details."
      );
    }

    if (parsed.data.status === "published") {
      validateUnitBeforePublish({
        title: parsed.data.title,
        subject_id: parsed.data.subjectId,
        grade_level_id: parsed.data.gradeLevelId,
        objectives: parsed.data.objectives,
      });
    }

    const supabase = await createSupabaseServerClient();

    if (id) {
      const existing = await fetchLearningUnitById(id);
      if (!existing) throw new AppError("NOT_FOUND", "Learning unit not found.");
      assertContentOwnership(
        session.userId,
        existing.author_id,
        session.profile.role
      );

      const nextVersion =
        parsed.data.status === "published"
          ? existing.version + 1
          : existing.version;

      const { error } = await supabase
        .from("learning_modules")
        .update({
          title: parsed.data.title,
          summary: parsed.data.summary,
          subject_id: parsed.data.subjectId,
          grade_level_id: parsed.data.gradeLevelId,
          game_map_id: parsed.data.gameMapId ?? null,
          objectives: parsed.data.objectives,
          status: parsed.data.status,
          is_published: parsed.data.status === "published",
          version: nextVersion,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);

      if (error) {
        throw new AppError("DATABASE_ERROR", "Failed to update learning unit.");
      }

      if (parsed.data.status === "published") {
        await recordContentVersionSnapshot(
          "unit",
          id,
          nextVersion,
          parsed.data,
          session.userId
        );
      }

      revalidatePath(LEARNING_CONTENT_ROUTES.units);
      revalidatePath(LEARNING_CONTENT_ROUTES.unitDetail(id));
      revalidatePortalContentCaches();
      return okResult({ id });
    }

    const { data, error } = await supabase
      .from("learning_modules")
      .insert({
        title: parsed.data.title,
        summary: parsed.data.summary,
        subject_id: parsed.data.subjectId,
        grade_level_id: parsed.data.gradeLevelId,
        game_map_id: parsed.data.gameMapId ?? null,
        objectives: parsed.data.objectives,
        author_id: session.userId,
        status: parsed.data.status,
        is_published: parsed.data.status === "published",
        version: 1,
      })
      .select("id")
      .single();

    if (error || !data) {
      throw new AppError("DATABASE_ERROR", "Failed to create learning unit.");
    }

    if (parsed.data.status === "published") {
      await recordContentVersionSnapshot(
        "unit",
        data.id,
        1,
        parsed.data,
        session.userId
      );
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: "CMS_UNIT_SAVED",
      resourceType: "learning_module",
      resourceId: data.id,
      metadata: { status: parsed.data.status },
    });

    revalidatePath(LEARNING_CONTENT_ROUTES.units);
    revalidatePortalContentCaches();
    return okResult({ id: data.id });
  } catch (error) {
    return errResult(error);
  }
}

export async function setUnitStatusAction(
  id: string,
  nextStatus: "draft" | "published" | "archived"
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAuthor();
    const existing = await fetchLearningUnitById(id);
    if (!existing) throw new AppError("NOT_FOUND", "Learning unit not found.");
    assertContentOwnership(
      session.userId,
      existing.author_id,
      session.profile.role
    );

    if (nextStatus === "published") {
      validateUnitBeforePublish(existing);
    }

    const nextVersion =
      nextStatus === "published" ? existing.version + 1 : existing.version;

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("learning_modules")
      .update({
        status: nextStatus,
        is_published: nextStatus === "published",
        version: nextVersion,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to update unit status.");
    }

    if (nextStatus === "published") {
      await recordContentVersionSnapshot(
        "unit",
        id,
        nextVersion,
        existing as unknown as Record<string, unknown>,
        session.userId
      );
    }

    revalidatePath(LEARNING_CONTENT_ROUTES.units);
    revalidatePath(LEARNING_CONTENT_ROUTES.unitDetail(id));
    revalidatePortalContentCaches();
    return okResult({ id });
  } catch (error) {
    return errResult(error);
  }
}

// --- Lessons ---

export async function saveLessonCmsAction(
  formData: FormData
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAuthor();
    const id = formData.get("id")?.toString() || null;
    const rawUrls = formData.get("resourceUrlsText")?.toString() ?? "";
    const resourceUrls = [...formData.getAll("attachmentUrls").map(String), ...rawUrls
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean)];

    const parsed = lessonCmsSchema.safeParse({
      moduleId: formData.get("moduleId"),
      title: formData.get("title"),
      instructions: formData.get("instructions") ?? "",
      bodyMarkdown: formData.get("bodyMarkdown"),
      orderIndex: formData.get("orderIndex") ?? 1,
      estimatedMinutes: formData.get("estimatedMinutes") ?? 10,
      imageUrl: formData.get("imageUrl") ?? "",
      resourceUrls,
      status: formData.get("status") ?? "draft",
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid lesson details."
      );
    }

    const parentModule = await fetchLearningUnitById(parsed.data.moduleId);
    if (!parentModule) throw new AppError("NOT_FOUND", "Parent module not found.");
    assertContentOwnership(session.userId, parentModule.author_id, session.profile.role);
    for (const url of parsed.data.resourceUrls) {
      if (url.startsWith("/api/learning-assets/") && session.profile.role !== "admin" && !url.startsWith(`/api/learning-assets/${session.userId}/`)) {
        throw new AppError("FORBIDDEN", "Only attach files uploaded by your account.");
      }
    }

    if (parsed.data.status === "published") {
      validateLessonBeforePublish({
        module_id: parsed.data.moduleId,
        instructions: parsed.data.instructions,
        body_markdown: parsed.data.bodyMarkdown,
      });
    }

    const supabase = await createSupabaseServerClient();

    if (id) {
      const existing = await fetchLessonById(id);
      if (!existing) throw new AppError("NOT_FOUND", "Lesson not found.");
      assertContentOwnership(
        session.userId,
        existing.author_id,
        session.profile.role
      );

      const nextVersion =
        parsed.data.status === "published"
          ? existing.version + 1
          : existing.version;

      const { error } = await supabase
        .from("lessons")
        .update({
          module_id: parsed.data.moduleId,
          title: parsed.data.title,
          instructions: parsed.data.instructions || null,
          body_markdown: parsed.data.bodyMarkdown,
          order_index: parsed.data.orderIndex,
          estimated_minutes: parsed.data.estimatedMinutes,
          image_url: parsed.data.imageUrl || null,
          resource_urls: parsed.data.resourceUrls,
          status: parsed.data.status,
          version: nextVersion,
        })
        .eq("id", id);

      if (error) {
        throw new AppError("DATABASE_ERROR", "Failed to update lesson.");
      }

      if (parsed.data.status === "published") {
        await recordContentVersionSnapshot(
          "lesson",
          id,
          nextVersion,
          parsed.data,
          session.userId
        );
      }

      revalidatePath(LEARNING_CONTENT_ROUTES.lessons);
      revalidatePath(LEARNING_CONTENT_ROUTES.lessonDetail(id));
      revalidatePortalContentCaches();
      return okResult({ id });
    }

    const { data, error } = await supabase
      .from("lessons")
      .insert({
        module_id: parsed.data.moduleId,
        title: parsed.data.title,
        instructions: parsed.data.instructions || null,
        body_markdown: parsed.data.bodyMarkdown,
        order_index: parsed.data.orderIndex,
        estimated_minutes: parsed.data.estimatedMinutes,
        image_url: parsed.data.imageUrl || null,
        resource_urls: parsed.data.resourceUrls,
        status: parsed.data.status,
        author_id: session.userId,
        version: 1,
      })
      .select("id")
      .single();

    if (error || !data) {
      throw new AppError("DATABASE_ERROR", "Failed to create lesson.");
    }

    if (parsed.data.status === "published") {
      await recordContentVersionSnapshot(
        "lesson",
        data.id,
        1,
        parsed.data,
        session.userId
      );
    }

    revalidatePath(LEARNING_CONTENT_ROUTES.lessons);
    revalidatePortalContentCaches();
    return okResult({ id: data.id });
  } catch (error) {
    return errResult(error);
  }
}

export async function setLessonStatusAction(
  id: string,
  nextStatus: "draft" | "published" | "archived"
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAuthor();
    const existing = await fetchLessonById(id);
    if (!existing) throw new AppError("NOT_FOUND", "Lesson not found.");
    assertContentOwnership(
      session.userId,
      existing.author_id,
      session.profile.role
    );

    if (nextStatus === "published") {
      validateLessonBeforePublish(existing);
    }

    const nextVersion =
      nextStatus === "published" ? existing.version + 1 : existing.version;

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("lessons")
      .update({ status: nextStatus, version: nextVersion })
      .eq("id", id);

    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to update lesson status.");
    }

    if (nextStatus === "published") {
      await recordContentVersionSnapshot(
        "lesson",
        id,
        nextVersion,
        existing as unknown as Record<string, unknown>,
        session.userId
      );
    }

    revalidatePath(LEARNING_CONTENT_ROUTES.lessons);
    revalidatePath(LEARNING_CONTENT_ROUTES.lessonDetail(id));
    revalidatePortalContentCaches();
    return okResult({ id });
  } catch (error) {
    return errResult(error);
  }
}

// --- Quests ---

export async function saveQuestCmsAction(
  formData: FormData
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAuthor();
    const id = formData.get("id")?.toString() || null;
    const requiredLessonIds = formData
      .getAll("requiredLessonIds")
      .map(String)
      .filter(Boolean);
    const rawObjectives =
      formData.get("learningObjectivesText")?.toString() ?? "";
    const learningObjectives = rawObjectives
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    const parsed = questCmsSchema.safeParse({
      title: formData.get("title"),
      description: formData.get("description"),
      learningModuleId: formData.get("learningModuleId")?.toString() || null,
      gameMapId: formData.get("gameMapId")?.toString() || null,
      npcIdentifier: formData.get("npcIdentifier")?.toString() || "guide_npc",
      npcName: formData.get("npcName")?.toString() || "World Mentor",
      npcDialogue: formData.get("npcDialogue") ?? "",
      npcCompletionDialogue: formData.get("npcCompletionDialogue") ?? "",
      instructions: formData.get("instructions") ?? "",
      learningObjectives,
      prerequisiteQuestId:
        formData.get("prerequisiteQuestId")?.toString() || null,
      requiredLessonIds,
      miniGameId: formData.get("miniGameId")?.toString() || null,
      assessmentId: formData.get("assessmentId")?.toString() || null,
      badgeId: formData.get("badgeId")?.toString() || null,
      xpReward: formData.get("xpReward") ?? 100,
      status: formData.get("status") ?? "draft",
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid quest details."
      );
    }

    if (parsed.data.status === "published") {
      validateQuestBeforePublish({
        learning_module_id: parsed.data.learningModuleId ?? null,
        game_map_id: parsed.data.gameMapId ?? null,
        npc_dialogue: parsed.data.npcDialogue,
        required_lesson_ids: parsed.data.requiredLessonIds,
        mini_game_id: parsed.data.miniGameId ?? null,
        assessment_id: parsed.data.assessmentId ?? null,
      });
    }

    await assertTeacherRewardWithinLimit(
      session.profile.role,
      "quest",
      parsed.data.xpReward
    );

    const supabase = await createSupabaseServerClient();

    if (id) {
      const existing = await fetchQuestCmsById(id);
      if (!existing) throw new AppError("NOT_FOUND", "Quest not found.");
      assertContentOwnership(
        session.userId,
        existing.created_by,
        session.profile.role
      );

      const nextVersion =
        parsed.data.status === "published"
          ? existing.version + 1
          : existing.version;

      const { error } = await supabase
        .from("quests")
        .update({
          title: parsed.data.title,
          description: parsed.data.description,
          learning_module_id: parsed.data.learningModuleId ?? null,
          game_map_id: parsed.data.gameMapId ?? null,
          npc_identifier: parsed.data.npcIdentifier,
          npc_name: parsed.data.npcName,
          npc_dialogue: parsed.data.npcDialogue || null,
          npc_completion_dialogue: parsed.data.npcCompletionDialogue || null,
          instructions: parsed.data.instructions || null,
          learning_objectives: parsed.data.learningObjectives,
          prerequisite_quest_id: parsed.data.prerequisiteQuestId ?? null,
          required_lesson_ids: parsed.data.requiredLessonIds,
          mini_game_id: parsed.data.miniGameId ?? null,
          assessment_id: parsed.data.assessmentId ?? null,
          badge_id: parsed.data.badgeId ?? null,
          xp_reward: parsed.data.xpReward,
          status: parsed.data.status,
          version: nextVersion,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);

      if (error) {
        throw new AppError("DATABASE_ERROR", "Failed to update quest.");
      }

      if (parsed.data.status === "published") {
        await recordContentVersionSnapshot(
          "quest",
          id,
          nextVersion,
          parsed.data,
          session.userId
        );
      }

      revalidatePath(LEARNING_CONTENT_ROUTES.quests);
      revalidatePath(LEARNING_CONTENT_ROUTES.questDetail(id));
      revalidatePortalContentCaches();
      return okResult({ id });
    }

    const { data, error } = await supabase
      .from("quests")
      .insert({
        title: parsed.data.title,
        description: parsed.data.description,
        learning_module_id: parsed.data.learningModuleId ?? null,
        game_map_id: parsed.data.gameMapId ?? null,
        npc_identifier: parsed.data.npcIdentifier,
        npc_name: parsed.data.npcName,
        npc_dialogue: parsed.data.npcDialogue || null,
        npc_completion_dialogue: parsed.data.npcCompletionDialogue || null,
        instructions: parsed.data.instructions || null,
        learning_objectives: parsed.data.learningObjectives,
        prerequisite_quest_id: parsed.data.prerequisiteQuestId ?? null,
        required_lesson_ids: parsed.data.requiredLessonIds,
        mini_game_id: parsed.data.miniGameId ?? null,
        assessment_id: parsed.data.assessmentId ?? null,
        badge_id: parsed.data.badgeId ?? null,
        xp_reward: parsed.data.xpReward,
        status: parsed.data.status,
        created_by: session.userId,
        version: 1,
      })
      .select("id")
      .single();

    if (error || !data) {
      throw new AppError("DATABASE_ERROR", "Failed to create quest.");
    }

    if (parsed.data.status === "published") {
      await recordContentVersionSnapshot(
        "quest",
        data.id,
        1,
        parsed.data,
        session.userId
      );
    }

    revalidatePath(LEARNING_CONTENT_ROUTES.quests);
    revalidatePortalContentCaches();
    return okResult({ id: data.id });
  } catch (error) {
    return errResult(error);
  }
}

export async function setQuestStatusAction(
  id: string,
  nextStatus: "draft" | "published" | "archived"
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAuthor();
    const existing = await fetchQuestCmsById(id);
    if (!existing) throw new AppError("NOT_FOUND", "Quest not found.");
    assertContentOwnership(
      session.userId,
      existing.created_by,
      session.profile.role
    );

    if (nextStatus === "published") {
      validateQuestBeforePublish(existing);
    }

    const nextVersion =
      nextStatus === "published" ? existing.version + 1 : existing.version;

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("quests")
      .update({
        status: nextStatus,
        version: nextVersion,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to update quest status.");
    }

    if (nextStatus === "published") {
      await recordContentVersionSnapshot(
        "quest",
        id,
        nextVersion,
        existing as unknown as Record<string, unknown>,
        session.userId
      );
    }

    revalidatePath(LEARNING_CONTENT_ROUTES.quests);
    revalidatePath(LEARNING_CONTENT_ROUTES.questDetail(id));
    revalidatePortalContentCaches();
    return okResult({ id });
  } catch (error) {
    return errResult(error);
  }
}

// --- Mini-Games ---

export async function saveMiniGameCmsAction(
  formData: FormData
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAuthor();
    const id = formData.get("id")?.toString() || null;
    const prompts = formData.getAll("itemPrompt").map((v) => String(v).trim());
    const answers = formData.getAll("itemAnswer").map((v) => String(v).trim());
    const items = prompts
      .map((prompt, index) => ({
        prompt,
        answer: answers[index] ?? "",
      }))
      .filter((pair) => pair.prompt && pair.answer);

    const mcPrompts = formData.getAll("mcPrompt").map((v) => String(v).trim());
    const mcOpt0 = formData.getAll("mcOpt0").map((v) => String(v).trim());
    const mcOpt1 = formData.getAll("mcOpt1").map((v) => String(v).trim());
    const mcOpt2 = formData.getAll("mcOpt2").map((v) => String(v).trim());
    const mcOpt3 = formData.getAll("mcOpt3").map((v) => String(v).trim());
    const mcCorrect = formData.getAll("mcCorrect").map((v) => Number(v));
    const mcFeedback = formData.getAll("mcFeedback").map((v) => String(v).trim());

    const mcQuestions = mcPrompts
      .map((prompt, i) => ({
        prompt,
        options: [mcOpt0[i], mcOpt1[i], mcOpt2[i], mcOpt3[i]].filter(
          (o): o is string => Boolean(o)
        ),
        correctIndex: mcCorrect[i] ?? 0,
        feedback: mcFeedback[i] ?? "",
      }))
      .filter((q) => q.prompt.length > 0 && q.options.length >= 2);

    const parsed = miniGameCmsSchema.safeParse({
      title: formData.get("title"),
      gameType: formData.get("gameType"),
      lessonId: formData.get("lessonId")?.toString() || null,
      passingScore: formData.get("passingScore") ?? 70,
      xpReward: formData.get("xpReward") ?? 25,
      instructions: formData.get("instructions") ?? "",
      sortingMode: formData.get("sortingMode") ?? "category",
      items,
      mcQuestions,
      status: formData.get("status") ?? "draft",
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid mini-game configuration."
      );
    }

    await assertTeacherRewardWithinLimit(
      session.profile.role,
      "mini_game",
      parsed.data.xpReward
    );

    if (parsed.data.lessonId) {
      const lesson = await fetchLessonById(parsed.data.lessonId);
      if (!lesson) throw new AppError("NOT_FOUND", "Associated lesson not found.");
      assertContentOwnership(session.userId, lesson.author_id, session.profile.role);
    }

    let configJson: Record<string, unknown>;
    if (
      parsed.data.gameType === "multiple_choice" ||
      parsed.data.gameType === "quiz_battle"
    ) {
      configJson = {
        questions: parsed.data.mcQuestions.map((q, idx) => ({
          id: `mc-${idx + 1}`,
          ...q,
        })),
      };
    } else if (parsed.data.gameType === "matching") {
      configJson = {
        pairs: parsed.data.items.map((it, idx) => ({
          id: `pair-${idx + 1}`,
          leftLabel: it.prompt,
          rightLabel: it.answer,
        })),
        items: parsed.data.items,
      };
    } else {
      const mode =
        parsed.data.gameType === "sequencing"
          ? "sequence"
          : parsed.data.sortingMode;
      configJson = {
        mode,
        items: parsed.data.items.map((it, idx) => ({
          id: `sort-${idx + 1}`,
          label: it.prompt,
          target: mode === "sequence" ? String(idx + 1) : it.answer,
          prompt: it.prompt,
          answer: mode === "sequence" ? String(idx + 1) : it.answer,
        })),
      };
    }

    if (parsed.data.status === "published") {
      validateMiniGameBeforePublish({
        items: parsed.data.items,
        questions: parsed.data.mcQuestions,
      });
    }

    const supabase = await createSupabaseServerClient();

    if (id) {
      const existing = await fetchMiniGameCmsById(id);
      if (!existing) throw new AppError("NOT_FOUND", "Mini-game not found.");
      assertContentOwnership(
        session.userId,
        existing.created_by,
        session.profile.role
      );

      const nextVersion =
        parsed.data.status === "published"
          ? existing.version + 1
          : existing.version;

      const { error } = await supabase
        .from("mini_games")
        .update({
          title: parsed.data.title,
          game_type: parsed.data.gameType,
          lesson_id: parsed.data.lessonId ?? null,
          passing_score: parsed.data.passingScore,
          xp_reward: parsed.data.xpReward,
          instructions: parsed.data.instructions || null,
          config_json: configJson,
          status: parsed.data.status,
          version: nextVersion,
        })
        .eq("id", id);

      if (error) {
        throw new AppError("DATABASE_ERROR", "Failed to update mini-game.");
      }

      if (parsed.data.status === "published") {
        await recordContentVersionSnapshot(
          "mini_game",
          id,
          nextVersion,
          parsed.data,
          session.userId
        );
      }

      revalidatePath(LEARNING_CONTENT_ROUTES.miniGames);
      revalidatePath(LEARNING_CONTENT_ROUTES.miniGameDetail(id));
      revalidatePortalContentCaches();
      return okResult({ id });
    }

    const { data, error } = await supabase
      .from("mini_games")
      .insert({
        title: parsed.data.title,
        game_type: parsed.data.gameType,
        lesson_id: parsed.data.lessonId ?? null,
        passing_score: parsed.data.passingScore,
        xp_reward: parsed.data.xpReward,
        instructions: parsed.data.instructions || null,
        config_json: configJson,
        created_by: session.userId,
        status: parsed.data.status,
        version: 1,
      })
      .select("id")
      .single();

    if (error || !data) {
      throw new AppError("DATABASE_ERROR", "Failed to create mini-game.");
    }

    if (parsed.data.status === "published") {
      await recordContentVersionSnapshot(
        "mini_game",
        data.id,
        1,
        parsed.data,
        session.userId
      );
    }

    revalidatePath(LEARNING_CONTENT_ROUTES.miniGames);
    revalidatePortalContentCaches();
    return okResult({ id: data.id });
  } catch (error) {
    return errResult(error);
  }
}

export async function setMiniGameStatusAction(
  id: string,
  nextStatus: "draft" | "published" | "archived"
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAuthor();
    const existing = await fetchMiniGameCmsById(id);
    if (!existing) throw new AppError("NOT_FOUND", "Mini-game not found.");
    assertContentOwnership(
      session.userId,
      existing.created_by,
      session.profile.role
    );

    if (nextStatus === "published") {
      validateMiniGameBeforePublish({
        items: existing.config_json?.items,
        pairs: existing.config_json?.pairs,
        questions: existing.config_json?.questions,
      });
    }

    const nextVersion =
      nextStatus === "published" ? existing.version + 1 : existing.version;

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("mini_games")
      .update({ status: nextStatus, version: nextVersion })
      .eq("id", id);

    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to update mini-game status.");
    }

    if (nextStatus === "published") {
      await recordContentVersionSnapshot(
        "mini_game",
        id,
        nextVersion,
        existing as unknown as Record<string, unknown>,
        session.userId
      );
    }

    revalidatePath(LEARNING_CONTENT_ROUTES.miniGames);
    revalidatePath(LEARNING_CONTENT_ROUTES.miniGameDetail(id));
    revalidatePortalContentCaches();
    return okResult({ id });
  } catch (error) {
    return errResult(error);
  }
}

// --- Assessments ---

export async function saveAssessmentCmsAction(
  formData: FormData
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAuthor();
    const id = formData.get("id")?.toString() || null;

    const prompts = formData.getAll("qPrompt").map((v) => String(v).trim());
    const qTypes = formData
      .getAll("qType")
      .map((v) => (v === "true_false" ? "true_false" : "multiple_choice"));
    const choices0 = formData.getAll("qChoice0").map((v) => String(v).trim());
    const choices1 = formData.getAll("qChoice1").map((v) => String(v).trim());
    const choices2 = formData.getAll("qChoice2").map((v) => String(v).trim());
    const choices3 = formData.getAll("qChoice3").map((v) => String(v).trim());
    const correctIndices = formData.getAll("qCorrect").map((v) => Number(v));
    const explanations = formData
      .getAll("qExplanation")
      .map((v) => String(v).trim());

    const questions = prompts
      .map((prompt, i) => {
        const questionType = qTypes[i] ?? "multiple_choice";
        const choices =
          questionType === "true_false"
            ? ["True", "False"]
            : [choices0[i], choices1[i], choices2[i], choices3[i]].filter(
                (c): c is string => Boolean(c)
              );
        const rawCorrect = correctIndices[i] ?? 0;
        const correctIndex =
          questionType === "true_false" ? Math.min(1, Math.max(0, rawCorrect)) : rawCorrect;

        return {
          prompt,
          questionType,
          choices,
          correctIndex,
          points: 1,
          explanation: explanations[i] ?? "",
        };
      })
      .filter((q) => q.prompt.length > 0);

    const rawBossId = formData.get("bossCharacterId")?.toString().trim() || null;
    let resolvedBossName =
      formData.get("bossName")?.toString().trim() || "Knowledge Guardian";
    let resolvedBossMaxHp = Number(formData.get("bossMaxHp") ?? 100);

    if (rawBossId) {
      const assignedBoss = await fetchBossCharacterById(rawBossId);
      if (!assignedBoss || !assignedBoss.is_active) {
        throw new AppError(
          "VALIDATION_ERROR",
          "Selected boss character is inactive or not found."
        );
      }
      if (!formData.get("bossName")?.toString().trim()) {
        resolvedBossName = assignedBoss.name;
      }
      if (!formData.get("bossMaxHp")) {
        resolvedBossMaxHp = assignedBoss.default_visual_health;
      }
    }

    const parsed = assessmentCmsSchema.safeParse({
      title: formData.get("title"),
      assessmentType: formData.get("assessmentType"),
      passingScore: formData.get("passingScore") ?? 70,
      maxAttempts: formData.get("maxAttempts") ?? 3,
      xpReward: formData.get("xpReward") ?? 50,
      showExplanations: formData.get("showExplanations") === "on",
      bossCharacterId: rawBossId,
      bossName: resolvedBossName,
      bossMaxHp: Number.isFinite(resolvedBossMaxHp) ? resolvedBossMaxHp : 100,
      instructions: formData.get("instructions") ?? "",
      questions,
      status: formData.get("status") ?? "draft",
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid assessment details."
      );
    }

    if (parsed.data.status === "published") {
      validateAssessmentBeforePublish({ questions: parsed.data.questions });
    }

    await assertTeacherRewardWithinLimit(
      session.profile.role,
      "assessment",
      parsed.data.xpReward
    );

    const supabase = await createSupabaseServerClient();
    let targetId = id;
    let nextVersion = 1;

    if (id) {
      const existing = await fetchAssessmentCmsById(id);
      if (!existing) throw new AppError("NOT_FOUND", "Assessment not found.");
      assertContentOwnership(
        session.userId,
        existing.created_by,
        session.profile.role
      );

      nextVersion =
        parsed.data.status === "published"
          ? existing.version + 1
          : existing.version;

      const { error } = await supabase
        .from("assessments")
        .update({
          title: parsed.data.title,
          assessment_type: parsed.data.assessmentType,
          passing_score: parsed.data.passingScore,
          max_attempts: parsed.data.maxAttempts,
          xp_reward: parsed.data.xpReward,
          show_explanations: parsed.data.showExplanations,
          boss_character_id: parsed.data.bossCharacterId ?? null,
          boss_name: parsed.data.bossName,
          boss_max_hp: parsed.data.bossMaxHp,
          student_max_hp: parsed.data.studentMaxHp,
          instructions: parsed.data.instructions || null,
          status: parsed.data.status,
          version: nextVersion,
        })
        .eq("id", id);

      if (error) {
        throw new AppError("DATABASE_ERROR", "Failed to update assessment.");
      }

      await supabase
        .from("assessment_questions")
        .delete()
        .eq("assessment_id", id);
    } else {
      const { data, error } = await supabase
        .from("assessments")
        .insert({
          title: parsed.data.title,
          assessment_type: parsed.data.assessmentType,
          passing_score: parsed.data.passingScore,
          max_attempts: parsed.data.maxAttempts,
          xp_reward: parsed.data.xpReward,
          show_explanations: parsed.data.showExplanations,
          boss_character_id: parsed.data.bossCharacterId ?? null,
          boss_name: parsed.data.bossName,
          boss_max_hp: parsed.data.bossMaxHp,
          student_max_hp: parsed.data.studentMaxHp,
          instructions: parsed.data.instructions || null,
          status: parsed.data.status,
          created_by: session.userId,
          version: 1,
        })
        .select("id")
        .single();

      if (error || !data) {
        throw new AppError("DATABASE_ERROR", "Failed to create assessment.");
      }
      targetId = data.id;
    }

    if (targetId && parsed.data.questions.length > 0) {
      await supabase.from("assessment_questions").insert(
        parsed.data.questions.map((q, idx) => ({
          assessment_id: targetId,
          prompt: q.prompt,
          question_type: q.questionType,
          options_json: q.choices,
          correct_option_index: q.correctIndex,
          points: q.points,
          explanation: q.explanation || null,
          order_index: idx + 1,
        }))
      );
    }

    if (targetId && parsed.data.status === "published") {
      await recordContentVersionSnapshot(
        "assessment",
        targetId,
        nextVersion,
        parsed.data,
        session.userId
      );
    }

    revalidatePath(LEARNING_CONTENT_ROUTES.assessments);
    if (targetId) {
      revalidatePath(LEARNING_CONTENT_ROUTES.assessmentDetail(targetId));
    }
    revalidatePortalContentCaches();

    return okResult({ id: targetId! });
  } catch (error) {
    return errResult(error);
  }
}

export async function setAssessmentStatusAction(
  id: string,
  nextStatus: "draft" | "published" | "archived"
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAuthor();
    const existing = await fetchAssessmentCmsById(id);
    if (!existing) throw new AppError("NOT_FOUND", "Assessment not found.");
    assertContentOwnership(
      session.userId,
      existing.created_by,
      session.profile.role
    );

    if (nextStatus === "published") {
      validateAssessmentBeforePublish({
        questions: (existing.questions ?? []).map((q) => ({
          choices: q.options_json,
          correctIndex: q.correct_option_index,
        })),
      });
    }

    const nextVersion =
      nextStatus === "published" ? existing.version + 1 : existing.version;

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("assessments")
      .update({ status: nextStatus, version: nextVersion })
      .eq("id", id);

    if (error) {
      throw new AppError(
        "DATABASE_ERROR",
        "Failed to update assessment status."
      );
    }

    if (nextStatus === "published") {
      await recordContentVersionSnapshot(
        "assessment",
        id,
        nextVersion,
        existing as unknown as Record<string, unknown>,
        session.userId
      );
    }

    revalidatePath(LEARNING_CONTENT_ROUTES.assessments);
    revalidatePath(LEARNING_CONTENT_ROUTES.assessmentDetail(id));
    revalidatePortalContentCaches();
    return okResult({ id });
  } catch (error) {
    return errResult(error);
  }
}
