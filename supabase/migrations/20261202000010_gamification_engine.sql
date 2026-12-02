-- Centralized Gamification Engine Migration:
-- Configurable level thresholds, admin-approved reward limits, configurable achievement rules,
-- immutable XP ledger protection, and atomic transactional reward processing RPC.

-- 1. Administrator-approved gamification limits (singleton config row)
create table if not exists public.gamification_settings (
  id integer primary key default 1 check (id = 1),
  max_quest_xp integer not null default 500 check (max_quest_xp between 0 and 10000),
  max_mini_game_xp integer not null default 150 check (max_mini_game_xp between 0 and 10000),
  max_assessment_xp integer not null default 250 check (max_assessment_xp between 0 and 10000),
  max_milestone_xp integer not null default 200 check (max_milestone_xp between 0 and 10000),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.gamification_settings (id)
values (1)
on conflict (id) do nothing;

alter table public.gamification_settings enable row level security;

create policy "gamification_settings_read_authenticated"
on public.gamification_settings for select to authenticated
using (true);

create policy "gamification_settings_admin_write"
on public.gamification_settings for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

-- 2. Configurable level thresholds
create table if not exists public.gamification_level_thresholds (
  level integer primary key check (level >= 1),
  title text not null,
  min_xp integer not null unique check (min_xp >= 0)
);

insert into public.gamification_level_thresholds (level, title, min_xp)
values
  (1, 'Curious Novice', 0),
  (2, 'Apprentice Explorer', 250),
  (3, 'Quest Seeker', 500),
  (4, 'Knowledge Ranger', 800),
  (5, 'Master Scholar', 1200),
  (6, 'Grand Champion', 1700)
on conflict (level) do nothing;

alter table public.gamification_level_thresholds enable row level security;

create policy "level_thresholds_read_authenticated"
on public.gamification_level_thresholds for select to authenticated
using (true);

create policy "level_thresholds_admin_write"
on public.gamification_level_thresholds for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

-- 3. Extend configurable achievement badges with milestone triggers & active state
alter table public.badges
  add column if not exists trigger_type text not null default 'xp_threshold'
    check (trigger_type in ('xp_threshold', 'quests_completed', 'assessments_passed', 'challenges_completed', 'manual_quest')),
  add column if not exists trigger_threshold integer not null default 0 check (trigger_threshold >= 0),
  add column if not exists is_active boolean not null default true;

create policy "badges_admin_write"
on public.badges for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

-- Align starter achievement rules & seed additional configurable educational milestones
update public.badges
set trigger_type = 'quests_completed',
    trigger_threshold = 1,
    xp_threshold = 0
where code = 'FIRST_QUEST';

update public.badges
set trigger_type = 'xp_threshold',
    trigger_threshold = 250
where code = 'RISING_SCHOLAR';

update public.badges
set trigger_type = 'xp_threshold',
    trigger_threshold = 500
where code = 'MASTER_EXPLORER';

insert into public.badges (code, name, description, xp_threshold, trigger_type, trigger_threshold, is_active)
values
  ('CHALLENGE_ACE', 'Challenge Ace', 'Completed 3 learning challenges accurately.', 0, 'challenges_completed', 3, true),
  ('ASSESSMENT_SCHOLAR', 'Assessment Scholar', 'Passed 2 verified boss assessments.', 0, 'assessments_passed', 2, true)
on conflict (code) do nothing;

-- 4. Strengthen student_xp_ledger immutability & traceability
alter table public.student_xp_ledger
  add column if not exists idempotency_key text,
  add column if not exists reason text not null default '',
  add column if not exists granted_by uuid references public.profiles (id) on delete set null;

create unique index if not exists uq_xp_ledger_idempotency_key
on public.student_xp_ledger (student_id, idempotency_key)
where idempotency_key is not null;

-- Allow teachers/admins to view milestone/ledger entries cleanly, while blocking ANY updates or deletes
create or replace function public.prevent_xp_ledger_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'IMMUTABLE_LEDGER: student_xp_ledger records cannot be modified or deleted.';
end;
$$;

drop trigger if exists trg_prevent_xp_ledger_mutation on public.student_xp_ledger;
create trigger trg_prevent_xp_ledger_mutation
before update or delete on public.student_xp_ledger
for each row execute function public.prevent_xp_ledger_mutation();

-- 5. Centralized Atomic Reward & Achievement Transaction RPC
create or replace function public.grant_verified_gamification_reward(
  p_student_id uuid,
  p_source_type text,
  p_source_id uuid default null,
  p_idempotency_key text default null,
  p_xp_override integer default null,
  p_reason text default '',
  p_direct_badge_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid := auth.uid();
  v_caller_role public.user_role := public.current_user_role();
  v_settings public.gamification_settings%rowtype;
  v_xp_delta integer := 0;
  v_reason text := coalesce(trim(p_reason), '');
  v_idempotency_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_quest_xp integer;
  v_quest_completed boolean;
  v_mg_xp integer;
  v_mg_passed boolean;
  v_ass_xp integer;
  v_ass_passed boolean;
  v_inserted_rows integer := 0;
  v_total_xp integer := 0;
  v_level integer := 1;
  v_quests_count integer := 0;
  v_assessments_count integer := 0;
  v_challenges_count integer := 0;
  v_awarded_badges uuid[] := '{}';
  v_direct_awarded uuid[] := '{}';
begin
  if p_source_type not in ('quest', 'mini_game', 'assessment', 'milestone') then
    raise exception 'VALIDATION_ERROR: Unsupported reward source type %.', p_source_type;
  end if;

  -- Authorization check when called from an authenticated session
  if v_caller_id is not null then
    if p_source_type = 'milestone' then
      if v_caller_role not in ('admin', 'teacher') then
        raise exception 'FORBIDDEN: Only authorized staff can grant educational milestone rewards.';
      end if;
    elsif v_caller_id <> p_student_id and v_caller_role <> 'admin' then
      raise exception 'FORBIDDEN: Cannot grant rewards to another student.';
    end if;
  end if;

  -- Transaction advisory lock per student serializes concurrent reward & badge checks
  perform pg_advisory_xact_lock(hashtext('gamification:' || p_student_id::text));

  select * into v_settings
  from public.gamification_settings
  where id = 1;

  if not found then
    insert into public.gamification_settings (id) values (1)
    on conflict (id) do nothing;
    select * into v_settings from public.gamification_settings where id = 1;
  end if;

  -- Verify source legitimacy & compute authoritative XP amount within admin caps
  if p_source_type = 'quest' then
    if p_source_id is null then
      raise exception 'VALIDATION_ERROR: Quest identifier is required.';
    end if;
    select q.xp_reward, (sqp.status = 'completed')
      into v_quest_xp, v_quest_completed
    from public.quests q
    left join public.student_quest_progress sqp
      on sqp.quest_id = q.id and sqp.student_id = p_student_id
    where q.id = p_source_id and q.status = 'published';

    if not found or not coalesce(v_quest_completed, false) then
      raise exception 'VALIDATION_ERROR: Quest completion is not verified.';
    end if;

    v_xp_delta := least(coalesce(v_quest_xp, 0), v_settings.max_quest_xp);
    v_idempotency_key := coalesce(v_idempotency_key, 'quest:' || p_source_id::text);
    if v_reason = '' then
      v_reason := 'Verified quest completion';
    end if;

  elsif p_source_type = 'mini_game' then
    if p_source_id is null then
      raise exception 'VALIDATION_ERROR: Mini-game identifier is required.';
    end if;
    select mg.xp_reward,
           exists (
             select 1 from public.student_minigame_attempts sma
             where sma.student_id = p_student_id
               and sma.mini_game_id = p_source_id
               and sma.completed = true
           )
      into v_mg_xp, v_mg_passed
    from public.mini_games mg
    where mg.id = p_source_id and mg.status = 'published';

    if not found or not coalesce(v_mg_passed, false) then
      raise exception 'VALIDATION_ERROR: Mini-game completion is not verified.';
    end if;

    v_xp_delta := least(coalesce(v_mg_xp, 0), v_settings.max_mini_game_xp);
    v_idempotency_key := coalesce(v_idempotency_key, 'mini_game:' || p_source_id::text);
    if v_reason = '' then
      v_reason := 'Verified mini-game challenge mastery';
    end if;

  elsif p_source_type = 'assessment' then
    if p_source_id is null then
      raise exception 'VALIDATION_ERROR: Assessment identifier is required.';
    end if;
    select a.xp_reward,
           exists (
             select 1 from public.assessment_submissions sub
             where sub.student_id = p_student_id
               and sub.assessment_id = p_source_id
               and sub.passed = true
           )
      into v_ass_xp, v_ass_passed
    from public.assessments a
    where a.id = p_source_id and a.status = 'published';

    if not found or not coalesce(v_ass_passed, false) then
      raise exception 'VALIDATION_ERROR: Passing assessment attempt is not verified.';
    end if;

    v_xp_delta := least(coalesce(v_ass_xp, 0), v_settings.max_assessment_xp);
    v_idempotency_key := coalesce(v_idempotency_key, 'assessment:' || p_source_id::text);
    if v_reason = '' then
      v_reason := 'Verified passing assessment';
    end if;

  elsif p_source_type = 'milestone' then
    if p_xp_override is null or p_xp_override <= 0 then
      raise exception 'VALIDATION_ERROR: Milestone XP reward must be positive.';
    end if;
    if p_xp_override > v_settings.max_milestone_xp then
      raise exception 'VALIDATION_ERROR: Milestone XP exceeds administrator limit (%).', v_settings.max_milestone_xp;
    end if;
    if v_reason = '' then
      raise exception 'VALIDATION_ERROR: A traceable educational reason is required for milestone rewards.';
    end if;
    if v_idempotency_key is null then
      raise exception 'VALIDATION_ERROR: Idempotency key is required for milestone rewards.';
    end if;

    v_xp_delta := p_xp_override;
  end if;

  -- Idempotent immutable XP ledger insertion
  if v_xp_delta > 0 then
    insert into public.student_xp_ledger (
      student_id,
      source_type,
      source_id,
      xp_delta,
      idempotency_key,
      reason,
      granted_by
    )
    values (
      p_student_id,
      p_source_type,
      p_source_id,
      v_xp_delta,
      v_idempotency_key,
      v_reason,
      v_caller_id
    )
    on conflict do nothing;

    get diagnostics v_inserted_rows = row_count;
  end if;

  -- Compute verified total XP & current level from configurable thresholds
  select coalesce(sum(xp_delta), 0) into v_total_xp
  from public.student_xp_ledger
  where student_id = p_student_id;

  select coalesce(max(level), 1) into v_level
  from public.gamification_level_thresholds
  where min_xp <= v_total_xp;

  -- Gather verified learning milestone counts for automatic badge eligibility
  select count(*) into v_quests_count
  from public.student_quest_progress
  where student_id = p_student_id and status = 'completed';

  select count(distinct assessment_id) into v_assessments_count
  from public.assessment_submissions
  where student_id = p_student_id and passed = true;

  select count(distinct mini_game_id) into v_challenges_count
  from public.student_minigame_attempts
  where student_id = p_student_id and completed = true;

  if p_direct_badge_id is not null then
    with direct_ins as (
      insert into public.student_badges (student_id, badge_id)
      select p_student_id, b.id
      from public.badges b
      where b.id = p_direct_badge_id and b.is_active = true
      on conflict (student_id, badge_id) do nothing
      returning badge_id
    )
    select coalesce(array_agg(badge_id), '{}') into v_direct_awarded from direct_ins;
  end if;

  with eligible_ins as (
    insert into public.student_badges (student_id, badge_id)
    select p_student_id, b.id
    from public.badges b
    where b.is_active = true
      and (
        (b.trigger_type = 'xp_threshold' and greatest(b.trigger_threshold, b.xp_threshold) <= v_total_xp)
        or (b.trigger_type = 'quests_completed' and b.trigger_threshold <= v_quests_count)
        or (b.trigger_type = 'assessments_passed' and b.trigger_threshold <= v_assessments_count)
        or (b.trigger_type = 'challenges_completed' and b.trigger_threshold <= v_challenges_count)
      )
    on conflict (student_id, badge_id) do nothing
    returning badge_id
  )
  select coalesce(array_agg(badge_id), '{}') into v_awarded_badges from eligible_ins;

  return jsonb_build_object(
    'xpAwarded', case when v_inserted_rows > 0 then v_xp_delta else 0 end,
    'duplicatePrevented', (v_xp_delta > 0 and v_inserted_rows = 0),
    'totalXp', v_total_xp,
    'level', v_level,
    'awardedBadgeIds', v_direct_awarded || v_awarded_badges
  );
end;
$$;

-- 6. Align complete_quest_transaction to use central reward cap & full achievement rules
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
  v_reward_result jsonb;
begin
  if auth.uid() is not null and auth.uid() <> p_student_id then
    raise exception 'FORBIDDEN: Cannot complete a quest on behalf of another student.';
  end if;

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

  if v_quest.prerequisite_quest_id is not null then
    select status into v_prereq_status
    from public.student_quest_progress
    where student_id = p_student_id
      and quest_id = v_quest.prerequisite_quest_id;

    if v_prereq_status is distinct from 'completed' then
      raise exception 'FORBIDDEN: Prerequisite quest must be completed first.';
    end if;
  end if;

  select * into v_progress
  from public.student_quest_progress
  where student_id = p_student_id
    and quest_id = p_quest_id
  for update;

  if found and v_progress.status = 'completed' then
    v_reward_result := public.grant_verified_gamification_reward(
      p_student_id,
      'quest',
      p_quest_id,
      'quest:' || p_quest_id::text,
      null,
      'Quest completed: ' || v_quest.title,
      v_quest.badge_id
    );

    return jsonb_build_object(
      'completed', true,
      'alreadyCompleted', true,
      'xpAwarded', 0,
      'totalXp', coalesce((v_reward_result->>'totalXp')::integer, 0),
      'awardedBadgeIds', coalesce(v_reward_result->'awardedBadgeIds', '[]'::jsonb)
    );
  end if;

  if not found or v_progress.mentor_interacted_at is null then
    raise exception 'VALIDATION_ERROR: Interact with the virtual mentor to begin this quest.';
  end if;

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

  update public.student_quest_progress
  set status = 'completed',
      xp_earned = v_quest.xp_reward,
      completed_at = now(),
      updated_at = now()
  where student_id = p_student_id
    and quest_id = p_quest_id;

  v_reward_result := public.grant_verified_gamification_reward(
    p_student_id,
    'quest',
    p_quest_id,
    'quest:' || p_quest_id::text,
    null,
    'Quest completed: ' || v_quest.title,
    v_quest.badge_id
  );

  return jsonb_build_object(
    'completed', true,
    'alreadyCompleted', false,
    'xpAwarded', coalesce((v_reward_result->>'xpAwarded')::integer, 0),
    'totalXp', coalesce((v_reward_result->>'totalXp')::integer, 0),
    'awardedBadgeIds', coalesce(v_reward_result->'awardedBadgeIds', '[]'::jsonb)
  );
end;
$$;
