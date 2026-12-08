-- The authenticated role and active classroom membership define the analytics scope.
create function public.teacher_progress_classes()
returns table (id uuid, name text, grade_id uuid, grade_name text, subject_id uuid, subject_name text)
language sql stable security invoker set search_path = ''
as $$
  select c.id, c.name, c.grade_level_id, g.name, c.subject_id, s.name
  from public.profiles actor
  join public.classrooms c on actor.role = 'admin' or c.teacher_id = actor.id
  join public.grade_levels g on g.id = c.grade_level_id
  join public.subjects s on s.id = c.subject_id
  where actor.id = (select auth.uid()) and actor.is_active
    and actor.role in ('teacher', 'admin') and not c.is_archived
$$;

create function public.teacher_progress_filters()
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with scope as (select * from public.teacher_progress_classes())
  select jsonb_build_object(
    'gradeLevels', coalesce((select jsonb_agg(jsonb_build_object('id', grade_id, 'name', grade_name)
      order by grade_name, grade_id) from (select distinct grade_id, grade_name from scope) g), '[]'),
    'subjects', coalesce((select jsonb_agg(jsonb_build_object('id', subject_id, 'name', subject_name)
      order by subject_name, subject_id) from (select distinct subject_id, subject_name from scope) s), '[]'),
    'classrooms', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name,
      'gradeLevelId', grade_id, 'subjectId', subject_id) order by name, id) from scope), '[]')
  )
$$;

create function public.get_teacher_progress_summary(
  p_classroom_id uuid, p_grade_id uuid, p_subject_id uuid, p_search text,
  p_page integer, p_size integer, p_class_detail boolean, p_activity_page integer
)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with settings as (
    select least(greatest(coalesce(p_size, 15), 1), 50) as page_size,
      lower(left(coalesce(p_search, ''), 100)) as search
  ), classes as (
    select * from public.teacher_progress_classes() c
    where (p_classroom_id is null or c.id = p_classroom_id)
      and (not p_class_detail or p_classroom_id is not null)
      and (p_grade_id is null or c.grade_id = p_grade_id)
      and (p_subject_id is null or c.subject_id = p_subject_id)
  ), members as (
    select c.id as class_id, e.student_id
    from classes c join public.classroom_enrollments e on e.classroom_id = c.id
  ), students as (
    select p.id, p.full_name, p.email
    from (select distinct student_id from members) m join public.profiles p on p.id = m.student_id
  ), matched as (
    select s.* from students s cross join settings cfg
    where strpos(lower(s.full_name), cfg.search) > 0 or strpos(lower(s.email), cfg.search) > 0
  ), roster as (
    select count(*) as total from matched
  ), pagination as (
    select r.total, cfg.page_size, least(greatest(coalesce(p_page, 1), 1),
      greatest(1, (r.total + cfg.page_size - 1) / cfg.page_size)) as page
    from settings cfg cross join roster r
  ), visible_students as (
    select * from matched order by lower(full_name), id
    limit (select page_size from pagination)
    offset (select (page - 1) * page_size from pagination)
  ), assigned as (
    select distinct a.classroom_id as class_id, a.quest_id
    from classes c join public.classroom_assignments a on a.classroom_id = c.id
    where a.quest_id is not null
  ), targets as (
    select a.class_id, a.quest_id
    from assigned a join public.quests q on q.id = a.quest_id
    where not p_class_detail or q.status = 'published'
    union all
    select c.id, q.id
    from classes c join public.game_maps w on w.subject_id = c.subject_id
    join public.quests q on q.game_map_id = w.id and q.status = 'published'
    where not exists (select 1 from assigned a where a.class_id = c.id)
  ), completions as (
    select m.class_id, count(*) as completed
    from members m join public.student_quest_progress p on p.student_id = m.student_id and p.status = 'completed'
    join targets t on t.class_id = m.class_id and t.quest_id = p.quest_id
    group by m.class_id
  ), target_counts as (
    select class_id, count(*) as total from targets group by class_id
  ), submissions as not materialized (
    select a.student_id, a.score_percent, a.passed, a.submitted_at
    from public.assessment_submissions a join students s on s.id = a.student_id
  ), scores as (
    select student_id, count(*) as attempts, sum(score_percent) as points,
      count(*) filter (where passed) as passed
    from submissions group by student_id
  ), class_sizes as (
    select m.class_id, count(*) as enrolled,
      round(sum(s.points) / nullif(sum(s.attempts), 0)) as mean_score,
      round(100.0 * sum(s.passed) / nullif(sum(s.attempts), 0)) as pass_rate
    from members m left join scores s on s.student_id = m.student_id
    group by m.class_id
  ), class_metrics as (
    select c.*, coalesce(n.enrolled, 0) as enrolled, coalesce(t.total, 0) as target_count,
      coalesce(k.completed, 0) as completed, coalesce(n.enrolled, 0) * coalesce(t.total, 0) as expected,
      n.mean_score, n.pass_rate
    from classes c left join class_sizes n on n.class_id = c.id
    left join target_counts t on t.class_id = c.id left join completions k on k.class_id = c.id
  ), student_rows as (
    select v.*, coalesce(s.attempts, 0) as attempts,
      round(s.points::numeric / nullif(s.attempts, 0)) as mean_score, coalesce(x.xp, 0) as xp,
      coalesce(t.total, 0) as target_count, coalesce(t.completed, 0) as completed,
      names.class_ids, names.class_names
    from visible_students v left join scores s on s.student_id = v.id
    cross join lateral (
      select sum(xp_delta) as xp from public.student_xp_ledger x where x.student_id = v.id
    ) x
    cross join lateral (
      select count(distinct t.quest_id) as total,
        count(distinct t.quest_id) filter (where p.status = 'completed') as completed
      from members m join targets t on t.class_id = m.class_id
      left join public.student_quest_progress p on p.student_id = v.id and p.quest_id = t.quest_id
      where m.student_id = v.id
    ) t
    cross join lateral (
      select jsonb_agg(c.id order by c.name, c.id) as class_ids,
        jsonb_agg(distinct c.name order by c.name) as class_names
      from members m join classes c on c.id = m.class_id where m.student_id = v.id
    ) names
  ), trend as (
    select (submitted_at at time zone 'UTC')::date as date, count(*) as attempts,
      round(avg(score_percent)) as average, count(*) filter (where passed) as passed
    from submissions group by 1 order by 1 desc limit 14
  ), activity_pagination as (
    select coalesce(sum(expected - completed), 0) as total, 15 as page_size,
      least(greatest(coalesce(p_activity_page, 1), 1),
        greatest(1, ceil(coalesce(sum(expected - completed), 0) / 15.0)))::integer as page
    from class_metrics where p_class_detail
  ), activity_rows as (
    select s.id as student_id, s.full_name, q.id as quest_id, q.title,
      coalesce(p.status::text, 'not_started') as status
    from members m join students s on s.id = m.student_id
    join targets t on t.class_id = m.class_id join public.quests q on q.id = t.quest_id
    left join public.student_quest_progress p on p.student_id = s.id and p.quest_id = q.id
    where p_class_detail and p.status is distinct from 'completed'
    order by lower(s.full_name), s.id, q.title, q.id
    limit (select page_size from activity_pagination)
    offset (select (page::bigint - 1) * page_size from activity_pagination)
  ), shared as (
    select jsonb_build_object(
      'studentRows', coalesce((select jsonb_agg(jsonb_build_object(
        'studentId', id, 'studentName', full_name, 'studentEmail', email,
        'classroomIds', class_ids, 'classroomNames', class_names,
        'completedQuests', completed, 'totalAssignedQuests', target_count,
        'incompleteQuests', target_count - completed,
        'completionPercent', coalesce(round(100.0 * completed / nullif(target_count, 0)), 0),
        'verifiedXp', xp, 'attemptsCount', attempts, 'averageScorePercent', mean_score
      ) order by lower(full_name), id) from student_rows), '[]'),
      'page', pagination.page, 'pageSize', pagination.page_size,
      'trend', coalesce((select jsonb_agg(jsonb_build_object('date', date, 'submissionCount', attempts,
        'averageScorePercent', average, 'passCount', passed) order by date) from trend), '[]')
    ) as payload
    from pagination
  )
  select case when p_class_detail then (
    select shared.payload || jsonb_build_object(
      'classroom', jsonb_build_object('id', c.id, 'name', c.name, 'gradeLevelName', c.grade_name,
        'subjectId', c.subject_id, 'subjectName', c.subject_name),
      'completionRatePercent', coalesce(round(100.0 * c.completed / nullif(c.expected, 0)), 0),
      'averageScorePercent', c.mean_score, 'passRatePercent', c.pass_rate,
      'targetQuests', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'title', q.title, 'xpReward', q.xp_reward)
        order by q.title, q.id) from targets t join public.quests q on q.id = t.quest_id), '[]'),
      'totalStudents', (select total from pagination),
      'activityPage', ap.page, 'activityPageSize', ap.page_size, 'totalIncompleteActivities', ap.total,
      'incompleteActivities', coalesce((select jsonb_agg(jsonb_build_object(
        'studentId', student_id, 'studentName', full_name, 'questId', quest_id, 'questTitle', title,
        'status', status) order by lower(full_name), student_id, title, quest_id) from activity_rows), '[]')
    ) from class_metrics c cross join activity_pagination ap
  ) else shared.payload || jsonb_build_object(
    'filters', public.teacher_progress_filters(),
    'totalClasses', (select count(*) from classes), 'totalStudents', (select count(*) from students),
    'totalStudentsMatched', (select total from pagination),
    'overallCompletionRatePercent', (select coalesce(round(100.0 * sum(completed) / nullif(sum(expected), 0)), 0) from class_metrics),
    'overallAverageScorePercent', (select round(sum(points) / nullif(sum(attempts), 0)) from scores),
    'classroomSummaries', coalesce((select jsonb_agg(jsonb_build_object(
      'classroomId', id, 'classroomName', name, 'gradeLevelName', grade_name, 'subjectName', subject_name,
      'enrolledStudentsCount', enrolled, 'targetQuestsCount', target_count, 'completedPairsCount', completed,
      'incompleteActivitiesCount', expected - completed,
      'completionRatePercent', coalesce(round(100.0 * completed / nullif(expected, 0)), 0),
      'averageScorePercent', mean_score
    ) order by name, id) from class_metrics), '[]')
  ) end from shared
$$;

revoke all on function public.teacher_progress_classes() from public, anon;
revoke all on function public.teacher_progress_filters() from public, anon;
revoke all on function public.get_teacher_progress_summary(uuid, uuid, uuid, text, integer, integer, boolean, integer) from public, anon;
grant execute on function public.teacher_progress_classes() to authenticated;
grant execute on function public.teacher_progress_filters() to authenticated;
grant execute on function public.get_teacher_progress_summary(uuid, uuid, uuid, text, integer, integer, boolean, integer) to authenticated;
