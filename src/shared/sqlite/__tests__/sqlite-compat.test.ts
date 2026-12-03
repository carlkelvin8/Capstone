// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSqliteCompatClient } from "../client";
import {
  signLocalSessionToken,
  verifyLocalSessionToken,
} from "../session";
import { ALL_PLAYABLE_CHARACTERS } from "@/modules/characters/registry";

const TEST_DB_PATH = path.join(
  os.tmpdir(),
  `questlearn-sqlite-test-${Date.now()}.db`
);

describe("SQLite Local Compatibility Layer", () => {
  const prevDbPath = process.env.SQLITE_DB_PATH;

  beforeAll(() => {
    process.env.SQLITE_DB_PATH = TEST_DB_PATH;
  });

  afterAll(() => {
    process.env.SQLITE_DB_PATH = prevDbPath;
    for (const suffix of ["", "-wal", "-shm"]) {
      const f = `${TEST_DB_PATH}${suffix}`;
      if (fs.existsSync(f)) {
        try {
          fs.unlinkSync(f);
        } catch {
          // Windows handle cleanup best-effort
        }
      }
    }
  });

  it("signs and verifies Edge-compatible session tokens and rejects tampered tokens", async () => {
    const token = await signLocalSessionToken({
      userId: "u-1",
      email: "student@questlearn.local",
      role: "student",
      isActive: true,
    });

    const verified = await verifyLocalSessionToken(token);
    expect(verified?.userId).toBe("u-1");
    expect(verified?.role).toBe("student");

    const tampered = `${token.slice(0, -4)}xxxx`;
    expect(await verifyLocalSessionToken(tampered)).toBeNull();
  });

  it("seeds demo accounts, all registered characters, bosses, worlds, and curriculum cleanly", async () => {
    const client = createSqliteCompatClient();

    const profilesRes = await client
      .from("profiles")
      .select("id, email, role, is_active")
      .order("email", { ascending: true });
    expect(profilesRes.error).toBeNull();
    expect((profilesRes.data as Array<{ email: string }>).map((p) => p.email)).toEqual([
      "admin@questlearn.local",
      "student@questlearn.local",
      "teacher@questlearn.local",
    ]);

    const charsRes = await client.from("playable_characters").select("slug, is_active");
    expect((charsRes.data as unknown[]).length).toBe(
      ALL_PLAYABLE_CHARACTERS.length
    );

    const bossesRes = await client
      .from("boss_characters")
      .select("slug, name, subject:subjects(code, name), game_map:game_maps(slug, title)");
    expect(bossesRes.error).toBeNull();
    const bosses = bossesRes.data as Array<{
      slug: string;
      subject: { code: string } | null;
      game_map: { slug: string } | null;
    }>;
    expect(bosses).toHaveLength(3);
    const golem = bosses.find((b) => b.slug === "knowledge-golem");
    expect(golem?.subject?.code).toBe("MATH");
    expect(golem?.game_map?.slug).toBe("numberland-valley");
  });

  it("supports character selection upsert, relational joins, and idempotent XP/quest RPCs", async () => {
    const client = createSqliteCompatClient();
    const studentId = "11111111-1111-4111-8111-111111111103";
    const mageId = "77777777-7777-4777-8777-777777777702";
    const questId = "99999999-9999-4999-8999-999999999905";

    const upsertRes = await client
      .from("student_character_selections")
      .upsert(
        {
          student_id: studentId,
          character_id: mageId,
        },
        { onConflict: "student_id" }
      );
    expect(upsertRes.error).toBeNull();

    const selectedRes = await client
      .from("student_character_selections")
      .select("character_id, character:playable_characters(slug, name)")
      .eq("student_id", studentId)
      .maybeSingle();

    const selected = selectedRes.data as {
      character: { slug: string; name: string } | null;
    } | null;
    expect(selected?.character?.slug).toBe("mage");

    // Quest completion RPC + idempotency check
    const firstComplete = await client.rpc("complete_quest_transaction", {
      p_student_id: studentId,
      p_quest_id: questId,
    });
    expect(firstComplete.error).toBeNull();
    const firstData = firstComplete.data as {
      completed: boolean;
      alreadyCompleted: boolean;
      xpAwarded: number;
      totalXp: number;
      awardedBadgeIds: string[];
    };
    expect(firstData.completed).toBe(true);
    expect(firstData.alreadyCompleted).toBe(false);
    expect(firstData.xpAwarded).toBe(100);
    expect(firstData.totalXp).toBe(100);
    expect(firstData.awardedBadgeIds.length).toBeGreaterThanOrEqual(1);

    const replayComplete = await client.rpc("complete_quest_transaction", {
      p_student_id: studentId,
      p_quest_id: questId,
    });
    const replayData = replayComplete.data as {
      alreadyCompleted: boolean;
      xpAwarded: number;
      totalXp: number;
    };
    expect(replayData.alreadyCompleted).toBe(true);
    expect(replayData.xpAwarded).toBe(0);
    expect(replayData.totalXp).toBe(100);
  });

  it("records lesson completion timestamps when the caller relies on database defaults", async () => {
    const client = createSqliteCompatClient();
    const completion = {
      student_id: "11111111-1111-4111-8111-111111111103",
      quest_id: "99999999-9999-4999-8999-999999999905",
      lesson_id: "99999999-9999-4999-8999-999999999902",
    };
    const result = await client.from("student_lesson_completions")
      .upsert(completion, { onConflict: "student_id,quest_id,lesson_id" });
    expect(result.error).toBeNull();
    const stored = await client.from("student_lesson_completions")
      .select("completed_at").eq("student_id", completion.student_id).maybeSingle();
    expect(stored.error).toBeNull();
    expect(Date.parse((stored.data as { completed_at: string }).completed_at)).toBeGreaterThan(0);
    const repeated = await client.from("student_lesson_completions")
      .upsert(completion, { onConflict: "student_id,quest_id,lesson_id" });
    expect(repeated.error).toBeNull();
    const rows = await client.from("student_lesson_completions")
      .select("id").eq("student_id", completion.student_id);
    expect(rows.data).toHaveLength(1);
  });
});
