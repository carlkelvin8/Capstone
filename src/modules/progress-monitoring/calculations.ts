/**
 * Documented Progress & Assessment Analytics Calculations
 * ---------------------------------------------------------
 * 1. Completion Percentage:
 *    - Given `completedCount` and `totalCount`, returns `0` if `totalCount <= 0`;
 *      otherwise `min(100, round((completedCount / totalCount) * 100))`.
 *    - Only verified `student_quest_progress.status = 'completed'` records count.
 *
 * 2. Class Completion Rate:
 *    - `targetQuestIds` = explicit quest assignments in `classroom_assignments` when
 *      present; otherwise all published quests mapped to the classroom's `subject_id`.
 *    - `expectedTotal = enrolledStudentsCount * targetQuestIds.length`.
 *    - Uses `calculateCompletionPercent(actualCompletedPairs, expectedTotal)`.
 *
 * 3. Assessment Summary:
 *    - Computed exclusively from persisted `assessment_submissions` rows.
 *    - `averageScorePercent`: `null` when zero attempts exist; otherwise `round(sum / count)`.
 *    - `passRatePercent`: `null` when zero attempts exist; otherwise `round((passed / count) * 100)`.
 *    - `bestScorePercent`: `null` when zero attempts exist; otherwise `max(score_percent)`.
 *
 * 4. Chronological Performance Trends:
 *    - Grouped strictly by UTC date (`YYYY-MM-DD`) of actual verified submissions
 *      without interpolation, smoothing, or synthetic data points.
 */

export function calculateCompletionPercent(
  completedCount: number,
  totalCount: number
): number {
  if (totalCount <= 0 || completedCount <= 0) {
    return 0;
  }
  return Math.min(100, Math.round((completedCount / totalCount) * 100));
}

export function calculateAssessmentSummaryStats(
  submissions: ReadonlyArray<{ scorePercent: number; passed: boolean }>
): {
  attemptsCount: number;
  passCount: number;
  averageScorePercent: number | null;
  bestScorePercent: number | null;
  passRatePercent: number | null;
} {
  if (submissions.length === 0) {
    return {
      attemptsCount: 0,
      passCount: 0,
      averageScorePercent: null,
      bestScorePercent: null,
      passRatePercent: null,
    };
  }

  let totalScore = 0;
  let passCount = 0;
  let bestScore = submissions[0]!.scorePercent;

  for (const s of submissions) {
    totalScore += s.scorePercent;
    if (s.passed) passCount += 1;
    if (s.scorePercent > bestScore) bestScore = s.scorePercent;
  }

  const attemptsCount = submissions.length;
  return {
    attemptsCount,
    passCount,
    averageScorePercent: Math.round(totalScore / attemptsCount),
    bestScorePercent: bestScore,
    passRatePercent: Math.round((passCount / attemptsCount) * 100),
  };
}

export interface DailyPerformanceTrendPoint {
  date: string;
  submissionCount: number;
  averageScorePercent: number;
  passCount: number;
}

export function buildAssessmentPerformanceTrend(
  submissions: ReadonlyArray<{
    scorePercent: number;
    passed: boolean;
    submittedAt: string;
  }>,
  maxPoints = 14
): DailyPerformanceTrendPoint[] {
  if (submissions.length === 0) return [];

  const buckets = new Map<
    string,
    { sumScore: number; count: number; passCount: number }
  >();

  for (const sub of submissions) {
    const dateKey = sub.submittedAt.slice(0, 10);
    if (!dateKey) continue;
    const prev = buckets.get(dateKey) ?? {
      sumScore: 0,
      count: 0,
      passCount: 0,
    };
    prev.sumScore += sub.scorePercent;
    prev.count += 1;
    if (sub.passed) prev.passCount += 1;
    buckets.set(dateKey, prev);
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-maxPoints)
    .map(([date, agg]) => ({
      date,
      submissionCount: agg.count,
      averageScorePercent: Math.round(agg.sumScore / agg.count),
      passCount: agg.passCount,
    }));
}
