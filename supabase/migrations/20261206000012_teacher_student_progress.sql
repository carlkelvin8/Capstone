create function public.get_teacher_student_progress(
  p_student_id uuid, p_quest_page integer, p_attempt_page integer
)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with shared_classes as (
    select c.* from public.teacher_progress_classes() c
    join public.classroom_enrollments e on e.classroom_id = c.id and e.student_id = p_student_id
  ), student as (
    select p.id, p.full_name, p.email from public.profiles p
    where p.id = p_student_id and p.role = 'student'
      and (
        exists (select 1 from shared_classes)
        or exists (select 1 from public.profiles actor
          where actor.id = (select auth.uid()) and actor.role = 'admin' and actor.is_active)
      )
  ), enrolled_subjects as (
    select distinct c.subject_id, c.subject_name from shared_classes c
    where exists (select 1 from student)
  ), quests as (
    select q.id, q.title, q.required_lesson_ids, q.mini_game_id, q.assessment_id,
      s.subject_id, s.subject_name, w.title as world_title,
      coalesce(p.status::text, 'not_started') as status, coalesce(p.xp_earned, 0) as xp,
      coalesce(p.completed_at, p.started_at) as updated_at
    from enrolled_subjects s join public.game_maps w on w.subject_id = s.subject_id
    join public.quests q on q.game_map_id = w.id and q.status = 'published'
    left join public.student_quest_progress p on p.student_id = p_student_id and p.quest_id = q.id
  ), quest_totals as (
    select s.subject_id, s.subject_name, count(q.id) as total,
      count(*) filter (where q.status = 'completed') as completed,
      count(*) filter (where q.status = 'in_progress') as in_progress
    from enrolled_subjects s left join quests q on q.subject_id = s.subject_id
    group by s.subject_id, s.subject_name
  ), quest_stats as (
    select coalesce(sum(total), 0) as total, coalesce(sum(completed), 0) as completed,
      least(greatest(coalesce(p_quest_page, 1), 1), greatest(1, ceil(coalesce(sum(total), 0) / 15.0)))::integer as page
    from quest_totals
  ), quest_page as (
    select * from quests order by lower(title), id
    limit 15 offset (select 15 * (page::bigint - 1) from quest_stats)
  ), activities as (
    select q.*, m.title as mini_game_title, a.title as assessment_title,
      (select count(*) from public.student_lesson_completions l
        where l.student_id = p_student_id and l.quest_id = q.id and l.lesson_id = any(q.required_lesson_ids)) as lessons_done,
      exists (select 1 from public.student_minigame_attempts g
        where g.student_id = p_student_id and g.mini_game_id = q.mini_game_id and g.completed) as game_done,
      exists (select 1 from public.assessment_submissions s
        where s.student_id = p_student_id and s.assessment_id = q.assessment_id and s.passed) as assessment_done
    from quest_page q left join public.mini_games m on m.id = q.mini_game_id
    left join public.assessments a on a.id = q.assessment_id
  ), submissions as not materialized (
    select s.id, s.assessment_id, s.assessment_title_snapshot, s.attempt_number, s.assessment_version,
      s.score_percent, s.points_earned, s.total_points, s.passed, s.submitted_at
    from student p join public.assessment_submissions s on s.student_id = p.id
  ), assessment_stats as (
    select count(*) as total, count(*) filter (where passed) as passed,
      round(avg(score_percent)) as average, max(score_percent) as best,
      round(100.0 * count(*) filter (where passed) / nullif(count(*), 0)) as pass_rate,
      least(greatest(coalesce(p_attempt_page, 1), 1), greatest(1, (count(*) + 14) / 15)) as page
    from submissions
  ), assessment_page as (
    select * from submissions order by submitted_at desc, id desc
    limit 15 offset (select 15 * (page - 1) from assessment_stats)
  )
  select jsonb_build_object(
    'student', jsonb_build_object('id', p.id, 'fullName', p.full_name, 'email', p.email),
    'sharedClassrooms', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'subjectName', subject_name)
      order by name, id) from shared_classes), '[]'),
    'totalXp', coalesce((select sum(xp_delta) from public.student_xp_ledger x where x.student_id = p.id), 0),
    'completedQuestsCount', q.completed, 'totalAssignedQuestsCount', q.total,
    'overallCompletionPercent', coalesce(round(100.0 * q.completed / nullif(q.total, 0)), 0),
    'assessmentStats', jsonb_build_object('attemptsCount', s.total, 'passCount', s.passed,
      'averageScorePercent', s.average, 'bestScorePercent', s.best, 'passRatePercent', s.pass_rate),
    'questPage', q.page, 'attemptPage', s.page, 'detailPageSize', 15,
    'subjectSummaries', coalesce((select jsonb_agg(jsonb_build_object('subjectId', subject_id,
      'subjectName', subject_name, 'completedQuests', completed, 'totalQuests', total,
      'completionPercent', coalesce(round(100.0 * completed / nullif(total, 0)), 0),
      'inProgressQuests', in_progress) order by subject_name, subject_id) from quest_totals), '[]'),
    'questActivities', coalesce((select jsonb_agg(jsonb_build_object('questId', id, 'questTitle', title,
      'subjectId', subject_id, 'subjectName', subject_name, 'worldTitle', world_title, 'status', status,
      'xpEarned', xp, 'requiredLessonsCount', cardinality(required_lesson_ids), 'completedLessonsCount', lessons_done,
      'miniGameTitle', mini_game_title, 'miniGameCompleted', game_done,
      'assessmentTitle', assessment_title, 'assessmentPassed', assessment_done, 'updatedAt', updated_at)
      order by lower(title), id) from activities), '[]'),
    'assessmentAttempts', coalesce((select jsonb_agg(jsonb_build_object('submissionId', a.id,
      'assessmentId', a.assessment_id, 'assessmentTitle', coalesce(a.assessment_title_snapshot, config.title, 'Assessment'),
      'assessmentType', coalesce(config.assessment_type::text, 'formative'),
      'attemptNumber', a.attempt_number, 'assessmentVersion', a.assessment_version,
      'scorePercent', a.score_percent, 'pointsEarned', a.points_earned, 'totalPoints', a.total_points,
      'passed', a.passed, 'submittedAt', a.submitted_at) order by a.submitted_at desc, a.id desc)
      from assessment_page a left join public.assessments config on config.id = a.assessment_id), '[]')
  ) from student p cross join quest_stats q cross join assessment_stats s
$$;

revoke all on function public.get_teacher_student_progress(uuid, integer, integer) from public, anon;
grant execute on function public.get_teacher_student_progress(uuid, integer, integer) to authenticated;
