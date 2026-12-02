import { AppError } from "@/shared/errors/app-error";
import { createSupabaseAdminClient } from "@/shared/supabase/admin";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import type { AssessmentType } from "@/shared/supabase/types";
import { processVerifiedRewardTransaction } from "@/modules/gamification/service";
import type {
  AssessmentQuestionType,
  AssessmentSessionStatus,
  PublishedAssessmentListItem,
  QuestionAnswerOutcome,
  SnapshotAssessmentQuestion,
  TeacherStudentAssessmentAttemptRow,
} from "./types";

export interface AssessmentRecord {
  id: string;
  title: string;
  assessment_type: AssessmentType;
  passing_score: number;
  created_at: string;
}

export interface AuthoritativeAssessmentRow {
  id: string;
  title: string;
  assessment_type: AssessmentType;
  instructions: string | null;
  passing_score: number;
  max_attempts: number;
  xp_reward: number;
  show_explanations: boolean;
  boss_character_id?: string | null;
  boss_name: string;
  boss_max_hp: number;
  student_max_hp: number;
  status: string;
  version: number;
  created_by: string;
}

export interface RawAssessmentSessionRow {
  id: string;
  assessment_id: string;
  student_id: string;
  quest_id: string | null;
  assessment_version: number;
  attempt_number: number;
  status: AssessmentSessionStatus;
  assessment_title_snapshot: string;
  passing_score_snapshot: number;
  show_explanations_snapshot: boolean;
  boss_name_snapshot: string;
  character_id_snapshot?: string | null;
  character_slug_snapshot?: string | null;
  character_name_snapshot?: string | null;
  boss_character_id_snapshot?: string | null;
  boss_slug_snapshot?: string | null;
  boss_asset_snapshot?: string | null;
  boss_effect_snapshot?: string | null;
  boss_max_hp: number;
  boss_hp: number;
  student_max_hp: number;
  student_hp: number;
  questions_snapshot_json: SnapshotAssessmentQuestion[];
  answers_json: Record<string, number>;
  question_outcomes_json: QuestionAnswerOutcome[];
  current_question_index: number;
  started_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface StoredSubmissionResultRow {
  id: string;
  session_id: string | null;
  assessment_id: string;
  student_id: string;
  quest_id: string | null;
  assessment_version: number;
  attempt_number: number;
  points_earned: number;
  total_points: number;
  score_percent: number;
  passed: boolean;
  boss_hp_remaining: number;
  student_hp_remaining: number;
  assessment_title_snapshot: string | null;
  passing_score_snapshot: number | null;
  feedback_snapshot_json: QuestionAnswerOutcome[];
  submitted_at: string;
  assessment?: {
    title?: string;
    max_attempts?: number;
    show_explanations?: boolean;
    boss_name?: string;
    boss_max_hp?: number;
    student_max_hp?: number;
  } | null;
}

function getPrivilegedOrServerClient() {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return createSupabaseAdminClient();
  }
  return createSupabaseServerClient();
}

export async function listAssessments(): Promise<AssessmentRecord[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("assessments")
    .select("id, title, assessment_type, passing_score, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load assessments.");
  }

  return (data ?? []) as AssessmentRecord[];
}

export async function listPublishedAssessmentsForStudent(
  studentId: string
): Promise<PublishedAssessmentListItem[]> {
  const supabase = await createSupabaseServerClient();
  const client = await getPrivilegedOrServerClient();

  const [assessRes, subsRes, activeSessionsRes] = await Promise.all([
    supabase
      .from("assessments")
      .select(
        "id, title, assessment_type, passing_score, max_attempts, xp_reward, boss_name"
      )
      .eq("status", "published")
      .order("created_at", { ascending: false }),
    supabase
      .from("assessment_submissions")
      .select("assessment_id, score_percent, passed")
      .eq("student_id", studentId),
    client
      .from("assessment_sessions")
      .select("assessment_id")
      .eq("student_id", studentId)
      .eq("status", "in_progress"),
  ]);

  if (assessRes.error || subsRes.error) {
    throw new AppError("DATABASE_ERROR", "Failed to load assessments.");
  }

  const activeSessionIds = new Set(
    (activeSessionsRes.data ?? []).map((row) => row.assessment_id)
  );

  return (assessRes.data ?? []).map((a) => {
    const subs = (subsRes.data ?? []).filter((s) => s.assessment_id === a.id);
    const bestScorePercent =
      subs.length > 0
        ? Math.max(...subs.map((s) => s.score_percent ?? 0))
        : null;

    return {
      id: a.id,
      title: a.title,
      assessmentType: a.assessment_type as AssessmentType,
      passingScore: a.passing_score,
      maxAttempts: a.max_attempts ?? 3,
      xpReward: a.xp_reward ?? 50,
      bossName: a.boss_name ?? "Knowledge Guardian",
      attemptsUsed: subs.length,
      bestScorePercent,
      passed: subs.some((s) => s.passed),
      hasInProgressSession: activeSessionIds.has(a.id),
    };
  });
}

export async function fetchAuthoritativeAssessmentBundle(
  assessmentId: string
): Promise<{
  assessment: AuthoritativeAssessmentRow;
  questions: SnapshotAssessmentQuestion[];
} | null> {
  const client = await getPrivilegedOrServerClient();

  const [assRes, qRes] = await Promise.all([
    client
      .from("assessments")
      .select(
        "id, title, assessment_type, instructions, passing_score, max_attempts, xp_reward, show_explanations, boss_character_id, boss_name, boss_max_hp, student_max_hp, status, version, created_by"
      )
      .eq("id", assessmentId)
      .maybeSingle(),
    client
      .from("assessment_questions")
      .select(
        "id, prompt, question_type, options_json, correct_option_index, points, order_index, explanation"
      )
      .eq("assessment_id", assessmentId)
      .order("order_index", { ascending: true }),
  ]);

  if (assRes.error || qRes.error) {
    throw new AppError("DATABASE_ERROR", "Failed to load assessment details.");
  }

  if (!assRes.data) return null;

  const questions: SnapshotAssessmentQuestion[] = (qRes.data ?? []).map((q) => {
    const qType =
      (q.question_type as AssessmentQuestionType | undefined) ??
      "multiple_choice";
    const options =
      qType === "true_false" && (!q.options_json || q.options_json.length < 2)
        ? ["True", "False"]
        : ((q.options_json ?? []) as string[]);

    return {
      id: q.id,
      prompt: q.prompt,
      questionType: qType,
      options,
      correctIndex: q.correct_option_index,
      points: q.points ?? 1,
      orderIndex: q.order_index ?? 1,
      explanation: q.explanation ?? null,
    };
  });

  return {
    assessment: assRes.data as AuthoritativeAssessmentRow,
    questions,
  };
}

export async function fetchStudentSubmissionsForAssessment(
  studentId: string,
  assessmentId: string
): Promise<
  Array<{
    id: string;
    attempt_number: number;
    score_percent: number;
    passed: boolean;
    submitted_at: string;
  }>
> {
  const client = await getPrivilegedOrServerClient();
  const { data, error } = await client
    .from("assessment_submissions")
    .select("id, attempt_number, score_percent, passed, submitted_at")
    .eq("student_id", studentId)
    .eq("assessment_id", assessmentId)
    .order("submitted_at", { ascending: false });

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load attempt history.");
  }

  return (data ?? []) as Array<{
    id: string;
    attempt_number: number;
    score_percent: number;
    passed: boolean;
    submitted_at: string;
  }>;
}

export async function fetchActiveInProgressSession(
  studentId: string,
  assessmentId: string
): Promise<RawAssessmentSessionRow | null> {
  const client = await getPrivilegedOrServerClient();
  const { data, error } = await client
    .from("assessment_sessions")
    .select("*")
    .eq("student_id", studentId)
    .eq("assessment_id", assessmentId)
    .eq("status", "in_progress")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to restore active session.");
  }

  return data as RawAssessmentSessionRow | null;
}

export async function insertAssessmentSession(params: {
  assessmentId: string;
  studentId: string;
  questId: string | null;
  assessmentVersion: number;
  attemptNumber: number;
  assessmentTitleSnapshot: string;
  passingScoreSnapshot: number;
  showExplanationsSnapshot: boolean;
  bossNameSnapshot: string;
  characterIdSnapshot?: string | null;
  characterSlugSnapshot?: string | null;
  characterNameSnapshot?: string | null;
  bossCharacterIdSnapshot?: string | null;
  bossSlugSnapshot?: string | null;
  bossAssetSnapshot?: string | null;
  bossEffectSnapshot?: string | null;
  bossMaxHp: number;
  studentMaxHp: number;
  questionsSnapshot: SnapshotAssessmentQuestion[];
}): Promise<RawAssessmentSessionRow> {
  const client = await getPrivilegedOrServerClient();
  const { data, error } = await client
    .from("assessment_sessions")
    .insert({
      assessment_id: params.assessmentId,
      student_id: params.studentId,
      quest_id: params.questId,
      assessment_version: params.assessmentVersion,
      attempt_number: params.attemptNumber,
      status: "in_progress",
      assessment_title_snapshot: params.assessmentTitleSnapshot,
      passing_score_snapshot: params.passingScoreSnapshot,
      show_explanations_snapshot: params.showExplanationsSnapshot,
      boss_name_snapshot: params.bossNameSnapshot,
      character_id_snapshot: params.characterIdSnapshot ?? null,
      character_slug_snapshot: params.characterSlugSnapshot ?? "swordsman",
      character_name_snapshot: params.characterNameSnapshot ?? "Swordsman",
      boss_character_id_snapshot: params.bossCharacterIdSnapshot ?? null,
      boss_slug_snapshot: params.bossSlugSnapshot ?? "knowledge-golem",
      boss_asset_snapshot: params.bossAssetSnapshot ?? null,
      boss_effect_snapshot: params.bossEffectSnapshot ?? "blue_math_energy",
      boss_max_hp: params.bossMaxHp,
      boss_hp: params.bossMaxHp,
      student_max_hp: params.studentMaxHp,
      student_hp: params.studentMaxHp,
      questions_snapshot_json: params.questionsSnapshot,
      answers_json: {},
      question_outcomes_json: [],
      current_question_index: 0,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new AppError("DATABASE_ERROR", "Failed to start assessment session.");
  }

  return data as RawAssessmentSessionRow;
}

export async function fetchAssessmentSessionById(
  sessionId: string
): Promise<RawAssessmentSessionRow | null> {
  const client = await getPrivilegedOrServerClient();
  const { data, error } = await client
    .from("assessment_sessions")
    .select("*")
    .eq("id", sessionId)
    .maybeSingle();

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load assessment session.");
  }

  return data as RawAssessmentSessionRow | null;
}

export async function updateAssessmentSessionProgress(params: {
  sessionId: string;
  answersJson: Record<string, number>;
  questionOutcomesJson: QuestionAnswerOutcome[];
  bossHp: number;
  studentHp: number;
  currentQuestionIndex: number;
  status: AssessmentSessionStatus;
  completedAt: string | null;
}): Promise<void> {
  const client = await getPrivilegedOrServerClient();
  const { error } = await client
    .from("assessment_sessions")
    .update({
      answers_json: params.answersJson,
      question_outcomes_json: params.questionOutcomesJson,
      boss_hp: params.bossHp,
      student_hp: params.studentHp,
      current_question_index: params.currentQuestionIndex,
      status: params.status,
      updated_at: new Date().toISOString(),
      completed_at: params.completedAt,
    })
    .eq("id", params.sessionId);

  if (error) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to persist assessment session progress."
    );
  }
}

export async function insertVerifiedAssessmentSubmission(params: {
  sessionId: string;
  assessmentId: string;
  studentId: string;
  questId: string | null;
  assessmentVersion: number;
  attemptNumber: number;
  answersOrdered: number[];
  pointsEarned: number;
  totalPoints: number;
  scorePercent: number;
  passed: boolean;
  bossHpRemaining: number;
  studentHpRemaining: number;
  assessmentTitleSnapshot: string;
  passingScoreSnapshot: number;
  feedbackSnapshot: QuestionAnswerOutcome[];
  characterSlugSnapshot?: string | null;
  bossSlugSnapshot?: string | null;
}): Promise<{ id: string; submitted_at: string }> {
  const client = await getPrivilegedOrServerClient();
  const { data, error } = await client
    .from("assessment_submissions")
    .insert({
      session_id: params.sessionId,
      assessment_id: params.assessmentId,
      student_id: params.studentId,
      quest_id: params.questId,
      assessment_version: params.assessmentVersion,
      attempt_number: params.attemptNumber,
      answers_json: params.answersOrdered,
      points_earned: params.pointsEarned,
      total_points: params.totalPoints,
      score_percent: params.scorePercent,
      passed: params.passed,
      boss_hp_remaining: params.bossHpRemaining,
      student_hp_remaining: params.studentHpRemaining,
      assessment_title_snapshot: params.assessmentTitleSnapshot,
      passing_score_snapshot: params.passingScoreSnapshot,
      feedback_snapshot_json: params.feedbackSnapshot,
      character_slug_snapshot: params.characterSlugSnapshot ?? "swordsman",
      boss_slug_snapshot: params.bossSlugSnapshot ?? "knowledge-golem",
    })
    .select("id, submitted_at")
    .single();

  if (error || !data) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to record verified assessment submission."
    );
  }

  return data as { id: string; submitted_at: string };
}

export async function awardAssessmentXpIdempotent(params: {
  studentId: string;
  assessmentId: string;
  xpReward: number;
}): Promise<number> {
  if (params.xpReward <= 0) return 0;
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return 0;

  const res = await processVerifiedRewardTransaction({
    studentId: params.studentId,
    actorId: params.studentId,
    actorRole: "student",
    sourceType: "assessment",
    sourceId: params.assessmentId,
    idempotencyKey: `assessment:${params.assessmentId}`,
    reason: "Passed verified assessment",
  });

  return res.xpAwarded;
}

export async function fetchStoredSubmissionResultById(
  submissionId: string
): Promise<StoredSubmissionResultRow | null> {
  const client = await getPrivilegedOrServerClient();
  const { data, error } = await client
    .from("assessment_submissions")
    .select(
      "id, session_id, assessment_id, student_id, quest_id, assessment_version, attempt_number, points_earned, total_points, score_percent, passed, boss_hp_remaining, student_hp_remaining, assessment_title_snapshot, passing_score_snapshot, feedback_snapshot_json, submitted_at, assessment:assessments(title, max_attempts, show_explanations, boss_name, boss_max_hp, student_max_hp)"
    )
    .eq("id", submissionId)
    .maybeSingle();

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load assessment result.");
  }

  return data as StoredSubmissionResultRow | null;
}

export async function fetchTeacherAssessmentAttempts(
  assessmentId: string
): Promise<TeacherStudentAssessmentAttemptRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("assessment_submissions")
    .select(
      "id, student_id, attempt_number, assessment_version, score_percent, points_earned, total_points, passed, submitted_at, student:profiles!assessment_submissions_student_id_fkey(full_name, email)"
    )
    .eq("assessment_id", assessmentId)
    .order("submitted_at", { ascending: false });

  if (error) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to load student assessment performance."
    );
  }

  return (data ?? []).map((row) => {
    const stu = row.student as unknown as {
      full_name?: string;
      email?: string;
    } | null;
    return {
      submissionId: row.id,
      studentId: row.student_id,
      studentName: stu?.full_name ?? "Student",
      studentEmail: stu?.email ?? "",
      attemptNumber: row.attempt_number ?? 1,
      assessmentVersion: row.assessment_version ?? 1,
      scorePercent: row.score_percent,
      pointsEarned: row.points_earned ?? 0,
      totalPoints: row.total_points ?? 0,
      passed: row.passed,
      submittedAt: row.submitted_at,
    };
  });
}
