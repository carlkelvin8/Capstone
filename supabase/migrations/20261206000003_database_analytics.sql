-- Aggregate curriculum metrics inside Postgres so raw student activity never
-- needs to be copied into the Next.js process for the administrator overview.
create or replace function public.get_curriculum_analytics()
returns table (
  category text,
  id uuid,
  title text,
  attempts bigint,
  failed bigint,
  failure_rate integer,
  learners bigint,
  mastered bigint,
  mastery_rate integer,
  dropoff bigint
)
language sql
stable
security definer
set search_path = ''
as $function$
  with scope_entities as (
    select 'subject'::text as category, s.id, s.name as title
    from public.subjects as s
    union all
    select 'unit'::text, m.id, m.title
    from public.learning_modules as m
    union all
    select 'boss'::text, a.id, a.title || ' — ' || coalesce(a.boss_name, 'Boss assessment')
    from public.assessments as a
  ),
  scope_assessments as (
    select distinct 'subject'::text as category, s.id as scope_id, q.assessment_id
    from public.subjects as s
    join public.learning_modules as m on m.subject_id = s.id
    join public.quests as q on q.learning_module_id = m.id
    where q.assessment_id is not null
    union
    select distinct 'subject'::text, s.id, q.assessment_id
    from public.subjects as s
    join public.game_maps as gm on gm.subject_id = s.id
    join public.quests as q on q.game_map_id = gm.id
    where q.assessment_id is not null
    union
    select distinct 'subject'::text, bc.subject_id, a.id
    from public.boss_characters as bc
    join public.assessments as a on a.boss_character_id = bc.id
    where bc.subject_id is not null
    union
    select distinct 'unit'::text, m.id, q.assessment_id
    from public.learning_modules as m
    join public.quests as q on q.learning_module_id = m.id
    where q.assessment_id is not null
    union
    select 'boss'::text, a.id, a.id
    from public.assessments as a
  ),
  attempt_metrics as (
    select sa.category, sa.scope_id,
      count(*) as attempts,
      count(*) filter (where sub.passed = false) as failed
    from scope_assessments as sa
    join public.assessment_submissions as sub on sub.assessment_id = sa.assessment_id
    group by sa.category, sa.scope_id
  ),
  session_metrics as (
    select sa.category, sa.scope_id,
      count(*) filter (
        where sess.status = 'abandoned'
          or (sess.status = 'in_progress' and sess.started_at <= now() - interval '7 days')
      ) as dropoff
    from scope_assessments as sa
    join public.assessment_sessions as sess on sess.assessment_id = sa.assessment_id
    group by sa.category, sa.scope_id
  ),
  learners as (
    select distinct sa.category, sa.scope_id, sub.student_id
    from scope_assessments as sa
    join public.assessment_submissions as sub on sub.assessment_id = sa.assessment_id
    union
    select distinct sa.category, sa.scope_id, sess.student_id
    from scope_assessments as sa
    join public.assessment_sessions as sess on sess.assessment_id = sa.assessment_id
  ),
  scope_sizes as (
    select category, scope_id, count(distinct assessment_id) as assessment_count
    from scope_assessments
    group by category, scope_id
  ),
  passed_by_learner as (
    select sa.category, sa.scope_id, sub.student_id,
      count(distinct sub.assessment_id) as passed_assessment_count
    from scope_assessments as sa
    join public.assessment_submissions as sub on sub.assessment_id = sa.assessment_id
    where sub.passed = true
    group by sa.category, sa.scope_id, sub.student_id
  ),
  learner_metrics as (
    select l.category, l.scope_id,
      count(*) as learners,
      count(*) filter (
        where ss.assessment_count > 0
          and coalesce(p.passed_assessment_count, 0) = ss.assessment_count
      ) as mastered
    from learners as l
    join scope_sizes as ss on ss.category = l.category and ss.scope_id = l.scope_id
    left join passed_by_learner as p
      on p.category = l.category and p.scope_id = l.scope_id and p.student_id = l.student_id
    group by l.category, l.scope_id
  )
  select e.category, e.id, e.title,
    coalesce(a.attempts, 0)::bigint as attempts,
    coalesce(a.failed, 0)::bigint as failed,
    case when coalesce(a.attempts, 0) = 0 then null
      else round(100.0 * a.failed / a.attempts)::integer end as failure_rate,
    coalesce(l.learners, 0)::bigint as learners,
    coalesce(l.mastered, 0)::bigint as mastered,
    case when coalesce(l.learners, 0) = 0 then null
      else round(100.0 * l.mastered / l.learners)::integer end as mastery_rate,
    coalesce(sm.dropoff, 0)::bigint as dropoff
  from scope_entities as e
  left join attempt_metrics as a on a.category = e.category and a.scope_id = e.id
  left join learner_metrics as l on l.category = e.category and l.scope_id = e.id
  left join session_metrics as sm on sm.category = e.category and sm.scope_id = e.id;
$function$;

create index if not exists idx_quests_module_assessment
  on public.quests (learning_module_id, assessment_id)
  where assessment_id is not null;
create index if not exists idx_quests_map_assessment
  on public.quests (game_map_id, assessment_id)
  where assessment_id is not null;
create index if not exists idx_assessment_sessions_assessment_started
  on public.assessment_sessions (assessment_id, started_at desc);

-- This RPC is only used by the authenticated server-side admin client.
revoke all on function public.get_curriculum_analytics() from public, anon, authenticated;
grant execute on function public.get_curriculum_analytics() to service_role;
