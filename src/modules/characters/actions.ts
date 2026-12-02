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
import { CHARACTER_ROUTES } from "./routes";
import { selectStudentCharacter } from "./service";

export async function selectCharacterAction(
  characterId: string
): Promise<ActionResult<{ characterId: string; slug: string; name: string }>> {
  try {
    const session = await getCurrentSession();
    if (!session) {
      throw new AppError(
        "UNAUTHORIZED",
        "Session expired. Please sign in again."
      );
    }

    const chosen = await selectStudentCharacter(
      session.userId,
      session.profile.role,
      session.userId,
      { characterId }
    );

    await recordSecurityEvent({
      actorId: session.userId,
      action: "STUDENT_CHARACTER_SELECTED",
      resourceType: "playable_character",
      resourceId: chosen.dbId,
      metadata: { slug: chosen.slug },
    });

    revalidatePath(CHARACTER_ROUTES.select);
    revalidatePath("/student/home");
    revalidatePath("/student/worlds");
    revalidatePath("/account");

    return okResult({
      characterId: chosen.dbId,
      slug: chosen.slug,
      name: chosen.name,
    });
  } catch (error) {
    return errResult(error);
  }
}
