-- Assessment Engine & Boss-Fight Quiz Interface Migration

-- 1. Extend assessments with retry/feedback policies, XP reward & optional boss battle visual rules
alter table public.assessments
  add column if not exists xp_reward integer not null default 50 check (xp_reward >= 0),
  add column if not exists show_explanations boolean not null default true,
  add column if not exists boss_name text not null default 'Knowledge Guardian',
  add column if not exists boss_max_hp integer not null default 100 check (boss_max_hp between 10 and 1000),
  add column if not exists student_max_hp integer not null default 100 check (student_max_hp between 10 and 1000);

-- 2. Extend assessment_questions to distinguish multiple_choice and true_false question types
alter table public.assessment_questions
  add column if not exists question_type text not null default 'multiple_choice'
  check (question_type in ('multiple_choice', 'true_false'));

-- 3. Dedicated assessment_sessions table for stateful attempts, frozen question snapshots, and resume support
create table if not exists public.assessment_sessions (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  quest_id uuid references public.quests (id) on delete set null,
  assessment_version integer not null default 1,
  attempt_number integer not null default 1 check (attempt_number >= 1),
  status text not null default 'in_progress' check (status in ('in_progress', 'completed', 'abandoned')),
  assessment_title_snapshot text not null default 'Assessment',
  passing_score_snapshot integer not null default 70 check (passing_score_snapshot between 0 and 100),
  show_explanations_snapshot boolean not null default true,
  boss_name_snapshot text not null default 'Knowledge Guardian',
  boss_max_hp integer not null default 100,
  boss_hp integer not null default 100,
  student_max_hp integer not null default 100,
  student_hp integer not null default 100,
  questions_snapshot_json jsonb not null default '[]'::jsonb,
  answers_json jsonb not null default '{}'::jsonb,
  question_outcomes_json jsonb not null default '[]'::jsonb,
  current_question_index integer not null default 0,
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_assessment_sessions_student_assessment
on public.assessment_sessions (student_id, assessment_id, status);

alter table public.assessment_sessions enable row level security;

-- Keep answer keys inside questions_snapshot_json confidential from direct student client queries;
-- students interact via server actions using privileged service queries after authorization checks.
create policy "assessment_sessions_staff_only"
on public.assessment_sessions for all to authenticated
using (public.current_user_role() in ('admin', 'teacher'))
with check (public.current_user_role() in ('admin', 'teacher'));

-- 4. Extend assessment_submissions with immutable snapshots, points breakdown, boss HP telemetry & duplicate guard
alter table public.assessment_submissions
  add column if not exists session_id uuid unique references public.assessment_sessions (id) on delete set null,
  add column if not exists quest_id uuid references public.quests (id) on delete set null,
  add column if not exists attempt_number integer not null default 1,
  add column if not exists points_earned integer not null default 0,
  add column if not exists total_points integer not null default 0,
  add column if not exists boss_hp_remaining integer not null default 100,
  add column if not exists student_hp_remaining integer not null default 100,
  add column if not exists assessment_title_snapshot text,
  add column if not exists passing_score_snapshot integer,
  add column if not exists feedback_snapshot_json jsonb not null default '[]'::jsonb;

create index if not exists idx_assessment_submissions_student_submitted
on public.assessment_submissions (student_id, submitted_at desc);

-- 5. Idempotency constraint on student_xp_ledger for standalone assessment rewards
create unique index if not exists uq_xp_ledger_assessment_reward
on public.student_xp_ledger (student_id, source_type, source_id)
where source_type = 'assessment' and source_id is not null;
