-- Learning Content Management System (CMS) Migration

-- 1. Extend learning_modules (Learning Units)
alter table public.learning_modules
  add column if not exists status public.quest_status not null default 'draft',
  add column if not exists objectives text[] not null default '{}',
  add column if not exists game_map_id uuid references public.game_maps (id) on delete set null,
  add column if not exists version integer not null default 1;

-- 2. Extend lessons
alter table public.lessons
  add column if not exists instructions text,
  add column if not exists image_url text,
  add column if not exists resource_urls text[] not null default '{}',
  add column if not exists status public.quest_status not null default 'draft',
  add column if not exists author_id uuid references public.profiles (id) on delete restrict,
  add column if not exists version integer not null default 1;

-- 3. Extend quests
alter table public.quests
  add column if not exists npc_dialogue text,
  add column if not exists instructions text,
  add column if not exists prerequisite_quest_id uuid references public.quests (id) on delete set null,
  add column if not exists required_lesson_ids uuid[] not null default '{}',
  add column if not exists mini_game_id uuid references public.mini_games (id) on delete set null,
  add column if not exists assessment_id uuid references public.assessments (id) on delete set null,
  add column if not exists version integer not null default 1;

-- 4. Extend mini_games
alter table public.mini_games
  add column if not exists instructions text,
  add column if not exists status public.quest_status not null default 'draft',
  add column if not exists version integer not null default 1;

-- 5. Extend assessments & questions & submissions
alter table public.assessments
  add column if not exists instructions text,
  add column if not exists status public.quest_status not null default 'draft',
  add column if not exists max_attempts integer not null default 3 check (max_attempts > 0),
  add column if not exists version integer not null default 1;

alter table public.assessment_questions
  add column if not exists explanation text;

alter table public.assessment_submissions
  add column if not exists assessment_version integer not null default 1;

-- 6. Stable Content Versions table
create table if not exists public.content_versions (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('unit', 'lesson', 'quest', 'mini_game', 'assessment')),
  entity_id uuid not null,
  version_number integer not null,
  snapshot_json jsonb not null,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (entity_type, entity_id, version_number)
);

create index if not exists idx_content_versions_entity on public.content_versions (entity_type, entity_id, version_number desc);

alter table public.content_versions enable row level security;

create policy "content_versions_staff_read"
on public.content_versions for select to authenticated
using (public.current_user_role() in ('admin', 'teacher'));

create policy "content_versions_staff_insert"
on public.content_versions for insert to authenticated
with check (public.current_user_role() in ('admin', 'teacher'));

-- 7. Tighten RLS so unpublished content does not leak to students
drop policy if exists "lessons_select" on public.lessons;
create policy "lessons_select_published_or_author"
on public.lessons for select to authenticated
using (
  status = 'published'
  or author_id = (select auth.uid())
  or public.current_user_role() = 'admin'
);

create policy "lessons_write_author_or_admin"
on public.lessons for all to authenticated
using (
  author_id = (select auth.uid())
  or public.current_user_role() = 'admin'
)
with check (
  public.current_user_role() in ('admin', 'teacher')
);

drop policy if exists "mini_games_select" on public.mini_games;
create policy "mini_games_select_published_or_author"
on public.mini_games for select to authenticated
using (
  status = 'published'
  or created_by = (select auth.uid())
  or public.current_user_role() = 'admin'
);

create policy "mini_games_write_author_or_admin"
on public.mini_games for all to authenticated
using (
  created_by = (select auth.uid())
  or public.current_user_role() = 'admin'
)
with check (
  public.current_user_role() in ('admin', 'teacher')
);

drop policy if exists "assessments_select" on public.assessments;
create policy "assessments_select_published_or_author"
on public.assessments for select to authenticated
using (
  status = 'published'
  or created_by = (select auth.uid())
  or public.current_user_role() = 'admin'
);

create policy "assessments_write_author_or_admin"
on public.assessments for all to authenticated
using (
  created_by = (select auth.uid())
  or public.current_user_role() = 'admin'
)
with check (
  public.current_user_role() in ('admin', 'teacher')
);

drop policy if exists "assessment_questions_select" on public.assessment_questions;
-- Only staff/authors read full question rows (including correct_option_index);
-- students receive sanitized question payloads via server-side service.
create policy "assessment_questions_staff_only"
on public.assessment_questions for all to authenticated
using (
  public.current_user_role() = 'admin'
  or exists (
    select 1 from public.assessments a
    where a.id = assessment_id and a.created_by = (select auth.uid())
  )
)
with check (
  public.current_user_role() in ('admin', 'teacher')
);
