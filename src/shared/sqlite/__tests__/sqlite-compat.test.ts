// @vitest-environment node
import { randomUUID } from "node:crypto";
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
import { getSqliteDb } from "../schema-and-seed";
import { readSqliteTeacherWorkspace } from "../teacher-workspace";
import { saveSqliteGameWorldState } from "../game-world-state";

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

  it("counts all teacher dashboard attempts while bounding recent activity", () => {
    const db = getSqliteDb();
    const { classroom_id, teacher_id, student_id } = db.prepare(`
      select e.classroom_id, c.teacher_id, e.student_id
      from classrooms c join classroom_enrollments e on e.classroom_id = c.id
      where not c.is_archived limit 1
    `).get() as { classroom_id: string; teacher_id: string; student_id: string };
    const baseline = readSqliteTeacherWorkspace(teacher_id);
    const submittedAt = new Date().toISOString();
    db.exec("savepoint dashboard_fixture");
    try {
      const secondClass = randomUUID();
      const otherTeacher = randomUUID();
      const otherClass = randomUUID();
      const otherStudent = randomUUID();
      const copyClass = db.prepare(`
        insert into classrooms
          (id, name, join_code, teacher_id, grade_level_id, subject_id, school_year_id, created_at, updated_at)
        select ?, ?, ?, ?, grade_level_id, subject_id, school_year_id, created_at, updated_at
        from classrooms where id = ?
      `);
      copyClass.run(secondClass, "Second class", secondClass, teacher_id, classroom_id);
      copyClass.run(otherClass, "Another teacher's class", otherClass, otherTeacher, classroom_id);
      const enroll = db.prepare(`
        insert into classroom_enrollments (id, classroom_id, student_id, enrolled_at) values (?, ?, ?, ?)
      `);
      enroll.run(randomUUID(), secondClass, student_id, submittedAt);
      enroll.run(randomUUID(), otherClass, otherStudent, submittedAt);
      const insert = db.prepare(`
        insert into assessment_submissions
          (id, assessment_id, student_id, submitted_at, score_percent, passed)
        values (?, ?, ?, ?, ?, ?)
      `);
      const assessment = db.prepare("select id from assessments limit 1").get() as { id: string };
      for (let i = 0; i < 250; i += 1) {
        insert.run(randomUUID(), assessment.id, student_id, submittedAt, i < 200 ? 90 : 40, i < 200 ? 1 : 0);
      }
      insert.run(randomUUID(), assessment.id, otherStudent, submittedAt, 10, 0);
      const summary = readSqliteTeacherWorkspace(teacher_id);
      expect(summary.assignedClassesCount).toBe(baseline.assignedClassesCount + 1);
      expect(summary.enrolledStudentsCount).toBe(baseline.enrolledStudentsCount);
      expect(summary.assessmentSubmissionsCount).toBe(baseline.assessmentSubmissionsCount + 250);
      expect(summary.recentActivity).toHaveLength(200);
      expect(summary.activityTrend.at(-1)?.value).toBe((baseline.activityTrend.at(-1)?.value ?? 0) + 250);
      expect(summary.passRatePercent).toBe(80);
      expect(summary.averageAssessmentPercent).toBe(80);
      expect(summary.scoreByClass[0]?.value).toBe(80);
      expect(summary.scoreByClass).toContainEqual({ label: "Second class", value: 80 });
      expect(readSqliteTeacherWorkspace(otherTeacher)).toMatchObject({
        assessmentSubmissionsCount: 1,
        averageAssessmentPercent: 10,
      });
    } finally {
      db.exec("rollback to dashboard_fixture; release dashboard_fixture");
    }
  });

  it("authorizes SQLite checkpoints and leaves unchanged rows untouched", () => {
    const db = getSqliteDb();
    const { world_id, student_id } = db.prepare(`
      select w.id as world_id, e.student_id from game_maps w
      join classrooms c on c.subject_id = w.subject_id
      join classroom_enrollments e on e.classroom_id = c.id
      where w.is_active and not c.is_archived limit 1
    `).get() as { world_id: string; student_id: string };
    db.exec("savepoint checkpoint_fixture");
    try {
      expect(saveSqliteGameWorldState(randomUUID(), "student", world_id, 92, 192, null)).toBe("forbidden");
      expect(saveSqliteGameWorldState(student_id, "student", world_id, 92, 192, randomUUID())).toBe("invalid-quest");
      expect(saveSqliteGameWorldState(student_id, "student", world_id, 92, 192, null)).toBe("saved");
      db.prepare("update student_world_states set updated_at = 'fixture' where student_id = ? and world_id = ?")
        .run(student_id, world_id);
      expect(saveSqliteGameWorldState(student_id, "student", world_id, 92, 192, null)).toBe("saved");
      expect(db.prepare("select player_x, updated_at from student_world_states where student_id = ? and world_id = ?")
        .get(student_id, world_id)).toMatchObject({ player_x: 92, updated_at: "fixture" });
    } finally {
      db.exec("rollback to checkpoint_fixture; release checkpoint_fixture");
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

  it("writes a correction history row and rejects a changed mark without a reason", async () => {
    const client = createSqliteCompatClient();
    const record = {
      id: randomUUID(),
      classroom_id: "55555555-5555-4555-8555-555555555501",
      student_id: "11111111-1111-4111-8111-111111111103",
      attendance_date: "2026-01-02",
      status: "absent",
      note: "",
      marked_by: "11111111-1111-4111-8111-111111111102",
      correction_reason: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const inserted = await client.from("attendance_records").upsert(record, {
      onConflict: "classroom_id,student_id,attendance_date",
    });
    expect(inserted.error).toBeNull();
    const dateRange = await client.from("attendance_records")
      .select("attendance_date")
      .gte("attendance_date", "2026-01-01")
      .lte("attendance_date", "2026-01-02");
    expect(dateRange.error).toBeNull();
    expect(dateRange.data).toEqual([{ attendance_date: record.attendance_date }]);

    const correctionPayload = {
      classroom_id: record.classroom_id,
      student_id: record.student_id,
      attendance_date: record.attendance_date,
      status: "present",
      note: "",
      marked_by: record.marked_by,
    };
    const missingReason = await client.from("attendance_records").upsert({
      ...correctionPayload, correction_reason: null,
    }, { onConflict: "classroom_id,student_id,attendance_date" });
    expect(missingReason.error?.message).toContain("correction reason");

    const corrected = await client.from("attendance_records").upsert({
      ...correctionPayload,
      correction_reason: "Student was present; original mark was entered in error.",
    }, { onConflict: "classroom_id,student_id,attendance_date" });
    expect(corrected.error).toBeNull();

    const stored = await client.from("attendance_records")
      .select("id, status")
      .eq("classroom_id", record.classroom_id)
      .eq("student_id", record.student_id)
      .eq("attendance_date", record.attendance_date)
      .maybeSingle();
    expect(stored.error).toBeNull();
    expect(stored.data).toMatchObject({ id: record.id, status: "present" });

    const history = await client.from("attendance_record_history")
      .select("attendance_date, from_status, to_status, correction_reason, changed_by, changed_by_name")
      .eq("attendance_record_id", record.id);
    expect(history.error).toBeNull();
    expect(history.data).toMatchObject([{
      attendance_date: record.attendance_date,
      from_status: "absent",
      to_status: "present",
      correction_reason: "Student was present; original mark was entered in error.",
      changed_by: record.marked_by,
      changed_by_name: "Ms. Elena Reyes",
    }]);

    const reportSummary = await client.rpc("get_attendance_report_summary", {
      p_classroom_ids: [record.classroom_id],
      p_from_date: record.attendance_date,
      p_to_date: record.attendance_date,
    });
    expect(reportSummary.error).toBeNull();
    expect(reportSummary.data).toMatchObject([{
      record_count: 1,
      present_count: 1,
      late_count: 0,
      absent_count: 0,
      excused_count: 0,
    }]);

    const correctionSummary = await client.rpc("get_attendance_correction_summary", {
      p_record_ids: [record.id],
    });
    expect(correctionSummary.error).toBeNull();
    expect(correctionSummary.data).toMatchObject([{
      attendance_record_id: record.id,
      correction_count: 1,
      from_status: "absent",
      to_status: "present",
      correction_reason: "Student was present; original mark was entered in error.",
      changed_by_name: "Ms. Elena Reyes",
    }]);

    await client.from("attendance_records").delete().eq("id", record.id);
  });
});
