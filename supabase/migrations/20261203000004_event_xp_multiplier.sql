-- Apply the active school event inside the existing idempotent reward transaction.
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
  if p_source_type <> 'milestone' then
    v_xp_delta := v_xp_delta * coalesce((select greatest(1, least(3, max(amount))) from public.class_updates where kind='event' and classroom_id is null and starts_at <= now() and ends_at > now()), 1);
  end if;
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
