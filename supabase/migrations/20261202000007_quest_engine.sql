-- Quest Engine Domain Migration: Step Persistence, Concurrency Locks & Atomic Completion RPC

-- 1. Extend quests with Virtual Mentor assignment, objectives, completion feedback, and badge eligibility
alter table public.quests
  add column if not exists npc_identifier text not null default 'guide_npc',
  add column if not exists npc_name text not null default 'World Mentor',
  add column if not exists npc_completion_dialogue text,
  add column if not exists learning_objectives text[] not null default '{}',
  add column if not exists badge_id uuid references public.badges (id) on delete set null;

create index if not exists idx_quests_prerequisite on public.quests (prerequisite_quest_id);
create index if not exists idx_quests_game_map_status on public.quests (game_map_id, status);

-- 2. Extend student_quest_progress for mentor interaction tracking
alter table public.student_quest_progress
  add column if not exists mentor_interacted_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

-- 3. Step-level persistence: student_lesson_completions
create table if not exists public.student_lesson_completions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  quest_id uuid not null references public.quests (id) on delete cascade,
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  completed_at timestamptz not null default now(),
  unique (student_id, quest_id, lesson_id)
);

create index if not exists idx_lesson_completions_student_quest
on public.student_lesson_completions (student_id, quest_id);

alter table public.student_lesson_completions enable row level security;

create policy "lesson_completions_select_own_or_staff"
on public.student_lesson_completions for select to authenticated
using (
  student_id = (select auth.uid())
  or public.current_user_role() in ('admin', 'teacher')
);

create policy "lesson_completions_insert_own"
on public.student_lesson_completions for insert to authenticated
with check (student_id = (select auth.uid()));

-- 4. Step-level persistence: student_minigame_attempts
create table if not exists public.student_minigame_attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  quest_id uuid references public.quests (id) on delete cascade,
  mini_game_id uuid not null references public.mini_games (id) on delete cascade,
  score_percent integer not null default 100 check (score_percent between 0 and 100),
  completed boolean not null default false,
  attempted_at timestamptz not null default now()
);

create index if not exists idx_minigame_attempts_student_game
on public.student_minigame_attempts (student_id, mini_game_id, completed);

alter table public.student_minigame_attempts enable row level security;

create policy "minigame_attempts_select_own_or_staff"
on public.student_minigame_attempts for select to authenticated
using (
  student_id = (select auth.uid())
  or public.current_user_role() in ('admin', 'teacher')
);

create policy "minigame_attempts_insert_own"
on public.student_minigame_attempts for insert to authenticated
with check (student_id = (select auth.uid()));

-- 5. Idempotency constraint on student_xp_ledger for quest rewards (prevents duplicate XP under concurrency)
create unique index if not exists uq_xp_ledger_quest_reward
on public.student_xp_ledger (student_id, source_type, source_id)
where source_type = 'quest' and source_id is not null;

-- 6. Configurable initial achievement badges
insert into public.badges (code, name, description, xp_threshold)
values
  ('FIRST_QUEST', 'Quest Pioneer', 'Completed your first learning quest.', 100),
  ('RISING_SCHOLAR', 'Rising Scholar', 'Earned 250 experience points across quests.', 250),
  ('MASTER_EXPLORER', 'Master Explorer', 'Earned 500 experience points across worlds.', 500)
on conflict (code) do nothing;

-- 7. Atomic, idempotent quest verification & completion RPC
create or replace function public.complete_quest_transaction(
  p_student_id uuid,
  p_quest_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_quest public.quests%rowtype;
  v_progress public.student_quest_progress%rowtype;
  v_prereq_status public.quest_progress_status;
  v_required_lessons_count integer;
  v_completed_lessons_count integer;
  v_minigame_done boolean;
  v_assessment_passed boolean;
  v_xp_inserted integer := 0;
  v_total_xp integer := 0;
  v_awarded_badges uuid[] := '{}';
begin
  -- Enforce caller identity when invoked from authenticated session
  if auth.uid() is not null and auth.uid() <> p_student_id then
    raise exception 'FORBIDDEN: Cannot complete a quest on behalf of another student.';
  end if;

  -- Transaction-scoped advisory lock per (student, quest) prevents concurrent race conditions
  perform pg_advisory_xact_lock(hashtext(p_student_id::text || ':' || p_quest_id::text));

  select * into v_quest
  from public.quests
  where id = p_quest_id;

  if not found then
    raise exception 'NOT_FOUND: Quest does not exist.';
  end if;

  if v_quest.status <> 'published' then
    raise exception 'FORBIDDEN: Unpublished quests cannot be completed.';
  end if;

  -- Check prerequisite quest completion
  if v_quest.prerequisite_quest_id is not null then
    select status into v_prereq_status
    from public.student_quest_progress
    where student_id = p_student_id
      and quest_id = v_quest.prerequisite_quest_id;

    if v_prereq_status is distinct from 'completed' then
      raise exception 'FORBIDDEN: Prerequisite quest must be completed first.';
    end if;
  end if;

  -- Lock existing progress row if present
  select * into v_progress
  from public.student_quest_progress
  where student_id = p_student_id
    and quest_id = p_quest_id
  for update;

  -- Idempotent return if already completed
  if found and v_progress.status = 'completed' then
    select coalesce(sum(xp_delta), 0) into v_total_xp
    from public.student_xp_ledger
    where student_id = p_student_id;

    return jsonb_build_object(
      'completed', true,
      'alreadyCompleted', true,
      'xpAwarded', 0,
      'totalXp', v_total_xp,
      'awardedBadgeIds', v_awarded_badges
    );
  end if;

  -- Verify mentor interaction / started state
  if not found or v_progress.mentor_interacted_at is null then
    raise exception 'VALIDATION_ERROR: Interact with the virtual mentor to begin this quest.';
  end if;

  -- Verify all required lessons are completed
  v_required_lessons_count := coalesce(array_length(v_quest.required_lesson_ids, 1), 0);
  if v_required_lessons_count > 0 then
    select count(distinct lesson_id) into v_completed_lessons_count
    from public.student_lesson_completions
    where student_id = p_student_id
      and quest_id = p_quest_id
      and lesson_id = any(v_quest.required_lesson_ids);

    if v_completed_lessons_count < v_required_lessons_count then
      raise exception 'VALIDATION_ERROR: Complete all required lessons before finishing this quest.';
    end if;
  end if;

  -- Verify required mini-game challenge is completed
  if v_quest.mini_game_id is not null then
    select exists (
      select 1 from public.student_minigame_attempts
      where student_id = p_student_id
        and mini_game_id = v_quest.mini_game_id
        and completed = true
    ) into v_minigame_done;

    if not v_minigame_done then
      raise exception 'VALIDATION_ERROR: Complete the required learning challenge before finishing this quest.';
    end if;
  end if;

  -- Verify required assessment is passed
  if v_quest.assessment_id is not null then
    select exists (
      select 1 from public.assessment_submissions
      where student_id = p_student_id
        and assessment_id = v_quest.assessment_id
        and passed = true
    ) into v_assessment_passed;

    if not v_assessment_passed then
      raise exception 'VALIDATION_ERROR: Pass the required assessment before finishing this quest.';
    end if;
  end if;

  -- Mark quest completed
  update public.student_quest_progress
  set status = 'completed',
      xp_earned = v_quest.xp_reward,
      completed_at = now(),
      updated_at = now()
  where student_id = p_student_id
    and quest_id = p_quest_id;

  -- Award XP idempotently
  if v_quest.xp_reward > 0 then
    insert into public.student_xp_ledger (student_id, source_type, source_id, xp_delta)
    values (p_student_id, 'quest', p_quest_id, v_quest.xp_reward)
    on conflict (student_id, source_type, source_id)
    where source_type = 'quest' and source_id is not null
    do nothing;

    get diagnostics v_xp_inserted = row_count;
  end if;

  select coalesce(sum(xp_delta), 0) into v_total_xp
  from public.student_xp_ledger
  where student_id = p_student_id;

  -- Award direct quest badge if configured
  if v_quest.badge_id is not null then
    insert into public.student_badges (student_id, badge_id)
    values (p_student_id, v_quest.badge_id)
    on conflict (student_id, badge_id) do nothing;
  end if;

  -- Award any XP threshold badges newly unlocked
  with inserted_badges as (
    insert into public.student_badges (student_id, badge_id)
    select p_student_id, b.id
    from public.badges b
    where b.xp_threshold > 0
      and b.xp_threshold <= v_total_xp
    on conflict (student_id, badge_id) do nothing
    returning badge_id
  )
  select coalesce(array_agg(badge_id), '{}') into v_awarded_badges
  from inserted_badges;

  return jsonb_build_object(
    'completed', true,
    'alreadyCompleted', false,
    'xpAwarded', case when v_xp_inserted > 0 then v_quest.xp_reward else 0 end,
    'totalXp', v_total_xp,
    'awardedBadgeIds', v_awarded_badges
  );
end;
$$;
