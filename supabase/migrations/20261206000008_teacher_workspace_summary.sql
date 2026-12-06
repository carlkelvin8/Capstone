create or replace function public.get_teacher_workspace_summary()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Manila')::date;
begin
  if not exists (
    select 1 from public.profiles p
    where p.id = v_user_id and p.is_active and p.role in ('teacher', 'admin')
  ) then
    raise exception 'Teacher access is required' using errcode = '42501';
  end if;

  return (
    with classes as (
      select id, name from public.classrooms where teacher_id = v_user_id and not is_archived
    ), members as (
      select distinct e.classroom_id, e.student_id
      from public.classroom_enrollments e join classes c on c.id = e.classroom_id
    ), students as (
      select distinct student_id from members
    ), submissions as not materialized (
      select s.* from public.assessment_submissions s join students using (student_id)
    ), quests as not materialized (
      select q.*, coalesce(q.completed_at, q.started_at) as occurred_at
      from public.student_quest_progress q join students using (student_id)
    ), assessment_metrics as (
      select count(*) as total, round(avg(score_percent)) as average,
        round(100.0 * count(*) filter (where passed) / nullif(count(*), 0)) as pass_rate
      from submissions
    ), class_scores as (
      select c.id, c.name, round(avg(s.score_percent)) as average
      from classes c join members m on m.classroom_id = c.id
      join public.assessment_submissions s on s.student_id = m.student_id
      group by c.id, c.name
    ), quest_metrics as (
      select status, count(*) as total from quests group by status
    ), events as (
      select submitted_at as occurred_at from submissions
      where submitted_at >= ((v_today - 13)::timestamp at time zone 'Asia/Manila')
      union all
      select occurred_at from quests
      where occurred_at >= ((v_today - 13)::timestamp at time zone 'Asia/Manila')
    ), trend as (
      select (occurred_at at time zone 'Asia/Manila')::date as day, count(*) as total
      from events group by 1
    ), recent as (
      (select 'sub-' || id as id, student_id, 'assessment' as kind,
        'Assessment submitted (' || score_percent || '%)' as summary, submitted_at as occurred_at
        from submissions order by submitted_at desc, id desc limit 200)
      union all
      (select 'quest-' || id as id, student_id, 'quest' as kind,
        'Quest ' || replace(status::text, '_', ' ') || ' (' || xp_earned || ' XP)' as summary, occurred_at
        from quests where occurred_at is not null order by occurred_at desc, id desc limit 200)
      order by occurred_at desc, id desc limit 200
    )
    select jsonb_build_object(
      'assignedClassesCount', (select count(*) from classes),
      'enrolledStudentsCount', (select count(*) from students),
      'publishedContentCount', (select count(*) from public.learning_modules where status = 'published'),
      'averageAssessmentPercent', a.average,
      'assessmentSubmissionsCount', a.total,
      'passRatePercent', a.pass_rate,
      'completedQuestsCount', coalesce((select total from quest_metrics where status = 'completed'), 0),
      'scoreByClass', coalesce((select jsonb_agg(jsonb_build_object('label', name, 'value', average) order by name, id) from class_scores), '[]'),
      'questStatusBreakdown', coalesce((select jsonb_agg(jsonb_build_object('label', status, 'value', total) order by status) from quest_metrics), '[]'),
      'activityTrend', (
        select jsonb_agg(jsonb_build_object('label', to_char(v_today - 13 + d.day_offset, 'Mon FMDD'),
          'value', coalesce(t.total, 0)) order by d.day_offset)
        from generate_series(0, 13) as d(day_offset)
        left join trend t on t.day = v_today - 13 + d.day_offset
      ),
      'recentActivity', coalesce((
        select jsonb_agg(jsonb_build_object('id', r.id, 'studentName', coalesce(p.full_name, 'Student'),
          'activityType', r.kind, 'summary', r.summary, 'occurredAt', r.occurred_at)
          order by r.occurred_at desc, r.id desc)
        from recent r left join public.profiles p on p.id = r.student_id
      ), '[]')
    )
    from assessment_metrics a
  );
end;
$$;

revoke all on function public.get_teacher_workspace_summary() from public, anon;
grant execute on function public.get_teacher_workspace_summary() to authenticated;
