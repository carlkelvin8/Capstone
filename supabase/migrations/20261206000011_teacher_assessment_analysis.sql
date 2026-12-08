create function public.get_teacher_assessment_analysis(
  p_classroom_id uuid, p_grade_id uuid, p_subject_id uuid, p_assessment_id uuid,
  p_search text, p_page integer, p_size integer
)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with settings as (
    select least(greatest(coalesce(p_size, 15), 1), 50) as page_size,
      lower(left(coalesce(p_search, ''), 100)) as search
  ), students as (
    select distinct e.student_id
    from public.teacher_progress_classes() c join public.classroom_enrollments e on e.classroom_id = c.id
    where (p_classroom_id is null or c.id = p_classroom_id)
      and (p_grade_id is null or c.grade_id = p_grade_id)
      and (p_subject_id is null or c.subject_id = p_subject_id)
  ), attempts as not materialized (
    select s.id, s.assessment_id, s.student_id, s.attempt_number, s.assessment_version,
      s.score_percent, s.points_earned, s.total_points, s.passed, s.submitted_at,
      coalesce(s.assessment_title_snapshot, a.title, 'Assessment') as title,
      coalesce(a.assessment_type::text, 'formative') as assessment_type,
      coalesce(a.passing_score, 70) as passing_score, p.full_name, p.email
    from students st join public.assessment_submissions s on s.student_id = st.student_id
    left join public.assessments a on a.id = s.assessment_id
    left join public.profiles p on p.id = s.student_id
  ), filtered as not materialized (
    select a.* from attempts a cross join settings cfg
    where (p_assessment_id is null or a.assessment_id = p_assessment_id)
      and (cfg.search = '' or strpos(lower(a.full_name), cfg.search) > 0
        or strpos(lower(a.email), cfg.search) > 0 or strpos(lower(a.title), cfg.search) > 0)
  ), assessment_options as (
    select distinct on (assessment_id) assessment_id, title
    from attempts order by assessment_id, submitted_at desc, id desc
  ), latest_filtered as (
    select distinct on (assessment_id) assessment_id, title, assessment_type, passing_score
    from filtered order by assessment_id, submitted_at desc, id desc
  ), breakdown as (
    select assessment_id, count(*) as attempts, count(distinct student_id) as students,
      count(*) filter (where passed) as passed, round(avg(score_percent)) as average,
      round(100.0 * count(*) filter (where passed) / count(*)) as pass_rate
    from filtered group by assessment_id
  ), stats as (
    select count(*) as total, count(*) filter (where passed) as passed,
      round(avg(score_percent)) as average, max(score_percent) as best,
      round(100.0 * count(*) filter (where passed) / nullif(count(*), 0)) as pass_rate
    from filtered
  ), pagination as (
    select cfg.page_size, least(greatest(coalesce(p_page, 1), 1),
      greatest(1, (s.total + cfg.page_size - 1) / cfg.page_size)) as page
    from settings cfg cross join stats s
  ), visible as (
    select * from filtered order by submitted_at desc, id desc
    limit (select page_size from pagination) offset (select (page - 1) * page_size from pagination)
  ), trend as (
    select (submitted_at at time zone 'UTC')::date as date, count(*) as attempts,
      round(avg(score_percent)) as average, count(*) filter (where passed) as passed
    from filtered group by 1 order by 1 desc limit 14
  )
  select jsonb_build_object(
    'filters', public.teacher_progress_filters() || jsonb_build_object(
      'assessments', coalesce((select jsonb_agg(jsonb_build_object('id', assessment_id, 'title', title)
        order by title, assessment_id) from assessment_options), '[]')),
    'summary', jsonb_build_object('attemptsCount', s.total, 'passCount', s.passed,
      'averageScorePercent', s.average, 'bestScorePercent', s.best, 'passRatePercent', s.pass_rate),
    'assessmentBreakdowns', coalesce((select jsonb_agg(jsonb_build_object('assessmentId', assessment_id,
      'title', title, 'assessmentType', assessment_type, 'passingScore', passing_score,
      'attemptsCount', attempts, 'uniqueStudents', students, 'passCount', passed,
      'averageScorePercent', average, 'passRatePercent', pass_rate)
      order by title, assessment_id) from breakdown join latest_filtered using (assessment_id)), '[]'),
    'submissions', coalesce((select jsonb_agg(jsonb_build_object(
      'submissionId', id, 'assessmentId', assessment_id, 'assessmentTitle', title,
      'studentId', student_id, 'studentName', coalesce(full_name, 'Student'), 'studentEmail', coalesce(email, ''),
      'attemptNumber', attempt_number, 'assessmentVersion', assessment_version,
      'scorePercent', score_percent, 'pointsEarned', points_earned, 'totalPoints', total_points,
      'passed', passed, 'submittedAt', submitted_at) order by submitted_at desc, id desc) from visible), '[]'),
    'totalSubmissions', s.total, 'page', p.page, 'pageSize', p.page_size,
    'trend', coalesce((select jsonb_agg(jsonb_build_object('date', date, 'submissionCount', attempts,
      'averageScorePercent', average, 'passCount', passed) order by date) from trend), '[]')
  ) from stats s cross join pagination p
$$;

create function public.can_inspect_teacher_progress_submission(p_submission_id uuid)
returns boolean
language sql stable security invoker set search_path = ''
as $$
  select exists (
    select 1 from public.assessment_submissions s
    join public.classroom_enrollments e on e.student_id = s.student_id
    join public.teacher_progress_classes() c on c.id = e.classroom_id
    where s.id = p_submission_id
  )
$$;

revoke all on function public.get_teacher_assessment_analysis(uuid, uuid, uuid, uuid, text, integer, integer) from public, anon;
grant execute on function public.get_teacher_assessment_analysis(uuid, uuid, uuid, uuid, text, integer, integer) to authenticated;
revoke all on function public.can_inspect_teacher_progress_submission(uuid) from public, anon;
grant execute on function public.can_inspect_teacher_progress_submission(uuid) to authenticated;
