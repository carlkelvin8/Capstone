import { AppError } from "@/shared/errors/app-error";
import { createSupabaseAdminClient } from "@/shared/supabase/admin";

export interface AttemptRow {
  assessment_id: string;
  student_id: string;
  passed: boolean;
  score_percent: number;
}

export interface SessionRow {
  assessment_id: string;
  student_id: string;
  status: string;
  started_at: string;
}

export interface MasteryMetrics {
  attempts: number;
  failed: number;
  failureRate: number | null;
  learners: number;
  mastered: number;
  masteryRate: number | null;
  dropoff: number;
}

export interface CurriculumAnalyticsRow extends MasteryMetrics {
  id: string;
  title: string;
}

/** Pure reference calculation retained for regression tests and local fixtures. */
export function summarizeMastery(
  assessmentIds: string[],
  submissions: AttemptRow[],
  sessions: SessionRow[],
  now = Date.now()
): MasteryMetrics {
  const wanted = new Set(assessmentIds);
  const attempts = submissions.filter((row) => wanted.has(row.assessment_id));
  const starts = sessions.filter((row) => wanted.has(row.assessment_id));
  const learners = new Set([...attempts, ...starts].map((row) => row.student_id));
  const passedByLearner = new Map<string, Set<string>>();
  for (const attempt of attempts) {
    if (!attempt.passed) continue;
    const passed = passedByLearner.get(attempt.student_id) ?? new Set<string>();
    passed.add(attempt.assessment_id);
    passedByLearner.set(attempt.student_id, passed);
  }

  const failed = attempts.filter((row) => !row.passed).length;
  const uniqueAssessmentIds = [...wanted];
  const mastered = uniqueAssessmentIds.length === 0
    ? 0
    : [...learners].filter((studentId) => {
        const passed = passedByLearner.get(studentId);
        return uniqueAssessmentIds.every((assessmentId) => passed?.has(assessmentId));
      }).length;
  const dropoff = starts.filter((row) => row.status === "abandoned"
    || (row.status === "in_progress" && now - Date.parse(row.started_at) >= 7 * 86_400_000)).length;

  return {
    attempts: attempts.length,
    failed,
    failureRate: attempts.length ? Math.round((failed / attempts.length) * 100) : null,
    learners: learners.size,
    mastered,
    masteryRate: learners.size ? Math.round((mastered / learners.size) * 100) : null,
    dropoff,
  };
}

interface DatabaseAnalyticsRow {
  category: "subject" | "unit" | "boss";
  id: string;
  title: string;
  attempts: number;
  failed: number;
  failure_rate: number | null;
  learners: number;
  mastered: number;
  mastery_rate: number | null;
  dropoff: number;
}

function toCurriculumAnalyticsRow(row: DatabaseAnalyticsRow): CurriculumAnalyticsRow {
  return {
    id: row.id,
    title: row.title,
    attempts: Number(row.attempts),
    failed: Number(row.failed),
    failureRate: row.failure_rate === null ? null : Number(row.failure_rate),
    learners: Number(row.learners),
    mastered: Number(row.mastered),
    masteryRate: row.mastery_rate === null ? null : Number(row.mastery_rate),
    dropoff: Number(row.dropoff),
  };
}

/** Loads only aggregated curriculum metrics; assessment histories stay in Postgres. */
export async function loadCurriculumAnalytics(): Promise<{
  subjects: CurriculumAnalyticsRow[];
  units: CurriculumAnalyticsRow[];
  bosses: CurriculumAnalyticsRow[];
}> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.rpc("get_curriculum_analytics");
  if (error) {
    throw new AppError("DATABASE_ERROR", "Unable to load curriculum analytics.");
  }

  const rows = (data ?? []) as unknown as DatabaseAnalyticsRow[];
  return {
    subjects: rows.filter((row) => row.category === "subject").map(toCurriculumAnalyticsRow),
    units: rows.filter((row) => row.category === "unit").map(toCurriculumAnalyticsRow),
    bosses: rows.filter((row) => row.category === "boss").map(toCurriculumAnalyticsRow),
  };
}
