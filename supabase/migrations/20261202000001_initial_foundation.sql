-- QuestLearn K-12 Initial Foundation Migration
-- PostgreSQL + Supabase RLS Schema

create extension if not exists "pgcrypto";

-- 1. Roles & Enums
create type public.user_role as enum ('admin', 'teacher', 'student');
create type public.quest_status as enum ('draft', 'published', 'archived');
create type public.quest_progress_status as enum ('not_started', 'in_progress', 'completed');
create type public.assessment_type as enum ('diagnostic', 'formative', 'summative');
create type public.mini_game_type as enum ('matching', 'sorting', 'sequencing', 'quiz_battle');

-- 2. Profiles (extends auth.users)
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text not null,
  role public.user_role not null default 'student',
  avatar_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_profiles_role on public.profiles (role);

-- Helper for RLS without recursive policy queries
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = (select auth.uid()) limit 1;
$$;

-- 3. Academic Management
create table public.school_years (
  id uuid primary key default gen_random_uuid(),
  label text not null unique,
  starts_on date not null,
  ends_on date not null,
  is_current boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.grade_levels (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  sort_order integer not null,
  created_at timestamptz not null default now()
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  created_at timestamptz not null default now()
);

-- 4. Classroom Management
create table public.classrooms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  join_code text not null unique,
  teacher_id uuid not null references public.profiles (id) on delete restrict,
  grade_level_id uuid not null references public.grade_levels (id) on delete restrict,
  subject_id uuid not null references public.subjects (id) on delete restrict,
  school_year_id uuid not null references public.school_years (id) on delete restrict,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_classrooms_teacher_id on public.classrooms (teacher_id);
create index idx_classrooms_grade_level_id on public.classrooms (grade_level_id);
create index idx_classrooms_subject_id on public.classrooms (subject_id);

create table public.classroom_enrollments (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  unique (classroom_id, student_id)
);

create index idx_enrollments_student_id on public.classroom_enrollments (student_id);

-- 5. Learning Content Management
create table public.learning_modules (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  summary text not null,
  subject_id uuid not null references public.subjects (id) on delete restrict,
  grade_level_id uuid not null references public.grade_levels (id) on delete restrict,
  author_id uuid not null references public.profiles (id) on delete restrict,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_learning_modules_author on public.learning_modules (author_id);
create index idx_learning_modules_subject_grade on public.learning_modules (subject_id, grade_level_id);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.learning_modules (id) on delete cascade,
  title text not null,
  body_markdown text not null,
  order_index integer not null default 1,
  estimated_minutes integer not null default 10,
  created_at timestamptz not null default now()
);

create index idx_lessons_module_id on public.lessons (module_id);

-- 6. Game Engine (Tiled Maps & World Definitions)
create table public.game_maps (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  tiled_map_path text not null,
  spawn_x integer not null default 4,
  spawn_y integer not null default 4,
  created_at timestamptz not null default now()
);

-- 7. Quest Engine
create table public.quests (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  classroom_id uuid references public.classrooms (id) on delete set null,
  learning_module_id uuid references public.learning_modules (id) on delete set null,
  game_map_id uuid references public.game_maps (id) on delete set null,
  created_by uuid not null references public.profiles (id) on delete restrict,
  xp_reward integer not null default 100 check (xp_reward >= 0),
  status public.quest_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_quests_classroom_id on public.quests (classroom_id);
create index idx_quests_created_by on public.quests (created_by);

create table public.quest_objectives (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests (id) on delete cascade,
  title text not null,
  objective_type text not null,
  target_ref_id uuid,
  order_index integer not null default 1,
  xp_value integer not null default 25 check (xp_value >= 0)
);

create index idx_quest_objectives_quest_id on public.quest_objectives (quest_id);

-- 8. Mini-Games
create table public.mini_games (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  game_type public.mini_game_type not null,
  lesson_id uuid references public.lessons (id) on delete set null,
  config_json jsonb not null default '{}'::jsonb,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);

create index idx_mini_games_lesson_id on public.mini_games (lesson_id);

-- 9. Assessments
create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  assessment_type public.assessment_type not null default 'formative',
  classroom_id uuid references public.classrooms (id) on delete set null,
  quest_id uuid references public.quests (id) on delete set null,
  passing_score integer not null default 70 check (passing_score between 0 and 100),
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);

create index idx_assessments_classroom_id on public.assessments (classroom_id);

create table public.assessment_questions (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  prompt text not null,
  options_json jsonb not null,
  correct_option_index integer not null,
  points integer not null default 1 check (points > 0),
  order_index integer not null default 1
);

create index idx_assessment_questions_assessment_id on public.assessment_questions (assessment_id);

create table public.assessment_submissions (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  answers_json jsonb not null,
  score_percent integer not null check (score_percent between 0 and 100),
  passed boolean not null,
  submitted_at timestamptz not null default now()
);

create index idx_submissions_assessment_student on public.assessment_submissions (assessment_id, student_id);

-- 10. Progress Monitoring & Gamification
create table public.student_quest_progress (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  quest_id uuid not null references public.quests (id) on delete cascade,
  status public.quest_progress_status not null default 'not_started',
  xp_earned integer not null default 0 check (xp_earned >= 0),
  started_at timestamptz,
  completed_at timestamptz,
  unique (student_id, quest_id)
);

create index idx_student_quest_progress_student on public.student_quest_progress (student_id);

create table public.student_xp_ledger (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  source_type text not null,
  source_id uuid,
  xp_delta integer not null,
  created_at timestamptz not null default now()
);

create index idx_xp_ledger_student_id on public.student_xp_ledger (student_id);

create table public.badges (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text not null,
  xp_threshold integer not null default 0
);

create table public.student_badges (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  badge_id uuid not null references public.badges (id) on delete cascade,
  awarded_at timestamptz not null default now(),
  unique (student_id, badge_id)
);

create index idx_student_badges_student on public.student_badges (student_id);

-- 11. System Security & Audit Logs
create table public.security_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  resource_type text not null,
  resource_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_audit_logs_actor_created on public.security_audit_logs (actor_id, created_at desc);

-- 12. Profile auto-provisioning trigger on auth.users insert
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, 'User'), '@', 1)),
    'student'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 13. Enable Row-Level Security on all tables
alter table public.profiles enable row level security;
alter table public.school_years enable row level security;
alter table public.grade_levels enable row level security;
alter table public.subjects enable row level security;
alter table public.classrooms enable row level security;
alter table public.classroom_enrollments enable row level security;
alter table public.learning_modules enable row level security;
alter table public.lessons enable row level security;
alter table public.game_maps enable row level security;
alter table public.quests enable row level security;
alter table public.quest_objectives enable row level security;
alter table public.mini_games enable row level security;
alter table public.assessments enable row level security;
alter table public.assessment_questions enable row level security;
alter table public.assessment_submissions enable row level security;
alter table public.student_quest_progress enable row level security;
alter table public.student_xp_ledger enable row level security;
alter table public.badges enable row level security;
alter table public.student_badges enable row level security;
alter table public.security_audit_logs enable row level security;

-- 14. Baseline RLS Policies
create policy "profiles_select_self_or_staff"
on public.profiles for select
to authenticated
using (
  id = (select auth.uid())
  or public.current_user_role() in ('admin', 'teacher')
);

create policy "profiles_update_self_or_admin"
on public.profiles for update
to authenticated
using (
  id = (select auth.uid())
  or public.current_user_role() = 'admin'
)
with check (
  id = (select auth.uid())
  or public.current_user_role() = 'admin'
);

create policy "academic_read_all_authenticated"
on public.school_years for select to authenticated using (true);
create policy "academic_admin_write_years"
on public.school_years for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

create policy "grade_levels_read_all"
on public.grade_levels for select to authenticated using (true);
create policy "grade_levels_admin_write"
on public.grade_levels for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

create policy "subjects_read_all"
on public.subjects for select to authenticated using (true);
create policy "subjects_admin_write"
on public.subjects for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

create policy "classrooms_select_authorized"
on public.classrooms for select to authenticated
using (
  public.current_user_role() = 'admin'
  or teacher_id = (select auth.uid())
  or exists (
    select 1 from public.classroom_enrollments ce
    where ce.classroom_id = id and ce.student_id = (select auth.uid())
  )
);

create policy "classrooms_teacher_admin_write"
on public.classrooms for all to authenticated
using (
  public.current_user_role() = 'admin'
  or teacher_id = (select auth.uid())
)
with check (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'teacher' and teacher_id = (select auth.uid()))
);

create policy "enrollments_select_authorized"
on public.classroom_enrollments for select to authenticated
using (
  student_id = (select auth.uid())
  or public.current_user_role() = 'admin'
  or exists (
    select 1 from public.classrooms c
    where c.id = classroom_id and c.teacher_id = (select auth.uid())
  )
);

create policy "enrollments_student_join_or_teacher_manage"
on public.classroom_enrollments for insert to authenticated
with check (
  student_id = (select auth.uid())
  or public.current_user_role() in ('admin', 'teacher')
);

create policy "learning_modules_select"
on public.learning_modules for select to authenticated
using (
  is_published = true
  or author_id = (select auth.uid())
  or public.current_user_role() = 'admin'
);

create policy "learning_modules_write"
on public.learning_modules for all to authenticated
using (
  author_id = (select auth.uid())
  or public.current_user_role() = 'admin'
)
with check (
  public.current_user_role() in ('admin', 'teacher')
);

create policy "lessons_select"
on public.lessons for select to authenticated using (true);

create policy "game_maps_select"
on public.game_maps for select to authenticated using (true);

create policy "quests_select"
on public.quests for select to authenticated
using (
  status = 'published'
  or created_by = (select auth.uid())
  or public.current_user_role() = 'admin'
);

create policy "quests_write"
on public.quests for all to authenticated
using (
  created_by = (select auth.uid())
  or public.current_user_role() = 'admin'
)
with check (
  public.current_user_role() in ('admin', 'teacher')
);

create policy "quest_objectives_select"
on public.quest_objectives for select to authenticated using (true);

create policy "mini_games_select"
on public.mini_games for select to authenticated using (true);

create policy "assessments_select"
on public.assessments for select to authenticated using (true);

create policy "assessment_questions_select"
on public.assessment_questions for select to authenticated using (true);

create policy "submissions_select_own_or_teacher"
on public.assessment_submissions for select to authenticated
using (
  student_id = (select auth.uid())
  or public.current_user_role() in ('admin', 'teacher')
);

create policy "submissions_insert_self"
on public.assessment_submissions for insert to authenticated
with check (student_id = (select auth.uid()));

create policy "quest_progress_select_own_or_teacher"
on public.student_quest_progress for select to authenticated
using (
  student_id = (select auth.uid())
  or public.current_user_role() in ('admin', 'teacher')
);

create policy "quest_progress_upsert_self"
on public.student_quest_progress for all to authenticated
using (student_id = (select auth.uid()))
with check (student_id = (select auth.uid()));

create policy "xp_ledger_select_own_or_teacher"
on public.student_xp_ledger for select to authenticated
using (
  student_id = (select auth.uid())
  or public.current_user_role() in ('admin', 'teacher')
);

create policy "badges_select_all"
on public.badges for select to authenticated using (true);

create policy "student_badges_select_own_or_teacher"
on public.student_badges for select to authenticated
using (
  student_id = (select auth.uid())
  or public.current_user_role() in ('admin', 'teacher')
);

create policy "audit_logs_admin_only"
on public.security_audit_logs for select to authenticated
using (public.current_user_role() = 'admin');
