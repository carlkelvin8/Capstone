"use server";

import { revalidatePath } from "next/cache";
import { isSupabaseConfigured } from "@/shared/config/env";
import {
  AppError,
  errResult,
  okResult,
  type ActionResult,
} from "@/shared/errors/app-error";
import { createSupabaseAdminClient } from "@/shared/supabase/admin";
import { getCurrentSession } from "@/modules/authentication/auth";
import { recordSecurityEvent } from "@/modules/system-security/service";
import { assertBossAdminAccess } from "./auth";
import { getBossEffectStyle } from "./registry";
import { BOSS_ROUTES } from "./routes";
import { bossCharacterSchema } from "./schemas";

async function requireBossAdmin() {
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }
  const session = await getCurrentSession();
  assertBossAdminAccess(session?.profile.role ?? null);
  return session!;
}

export async function saveBossCharacterAction(
  formData: FormData
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireBossAdmin();
    const id = formData.get("id")?.toString() || undefined;

    const parsed = bossCharacterSchema.safeParse({
      id,
      slug: formData.get("slug"),
      name: formData.get("name"),
      description: formData.get("description"),
      subjectId: formData.get("subjectId")?.toString() || null,
      gameMapId: formData.get("gameMapId")?.toString() || null,
      portraitAsset: formData.get("portraitAsset"),
      gameplayAsset: formData.get("gameplayAsset"),
      visualEffectType: formData.get("visualEffectType"),
      defaultVisualHealth: formData.get("defaultVisualHealth") ?? 100,
      isActive: formData.get("isActive") === "on",
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid boss configuration."
      );
    }

    const admin = createSupabaseAdminClient();
    const effect = getBossEffectStyle(parsed.data.visualEffectType);
    const payload = {
      slug: parsed.data.slug,
      name: parsed.data.name,
      description: parsed.data.description,
      subject_id: parsed.data.subjectId ?? null,
      game_map_id: parsed.data.gameMapId ?? null,
      portrait_asset: parsed.data.portraitAsset,
      gameplay_asset: parsed.data.gameplayAsset,
      visual_effect_type: parsed.data.visualEffectType,
      default_visual_health: parsed.data.defaultVisualHealth,
      animation_config: {
        animationMode: "procedural",
        effectColor: effect.colorHex,
      },
      is_active: parsed.data.isActive,
      updated_at: new Date().toISOString(),
    };

    let targetId = id;
    if (id) {
      const { error } = await admin
        .from("boss_characters")
        .update(payload)
        .eq("id", id);

      if (error) {
        throw new AppError("DATABASE_ERROR", "Failed to update boss character.");
      }
    } else {
      const { data, error } = await admin
        .from("boss_characters")
        .insert(payload)
        .select("id")
        .single();

      if (error || !data) {
        throw new AppError(
          "CONFLICT",
          "Failed to create boss character. Ensure slug is unique."
        );
      }
      targetId = data.id;
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: id ? "ADMIN_BOSS_UPDATED" : "ADMIN_BOSS_CREATED",
      resourceType: "boss_character",
      resourceId: targetId ?? null,
      metadata: { slug: parsed.data.slug, isActive: parsed.data.isActive },
    });

    revalidatePath(BOSS_ROUTES.adminIndex);
    if (targetId) {
      revalidatePath(BOSS_ROUTES.adminDetail(targetId));
    }

    return okResult({ id: targetId! });
  } catch (error) {
    return errResult(error);
  }
}

export async function toggleBossStatusAction(
  id: string,
  nextActive: boolean
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireBossAdmin();
    const admin = createSupabaseAdminClient();
    const { error } = await admin
      .from("boss_characters")
      .update({
        is_active: nextActive,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to update boss availability.");
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: nextActive ? "ADMIN_BOSS_ENABLED" : "ADMIN_BOSS_DISABLED",
      resourceType: "boss_character",
      resourceId: id,
      metadata: {},
    });

    revalidatePath(BOSS_ROUTES.adminIndex);
    revalidatePath(BOSS_ROUTES.adminDetail(id));
    return okResult({ id });
  } catch (error) {
    return errResult(error);
  }
}
