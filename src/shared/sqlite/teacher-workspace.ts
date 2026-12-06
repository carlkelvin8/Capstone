import { AppError } from "@/shared/errors/app-error";
import type { TeacherWorkspaceSummary } from "@/modules/teacher/db";
import { getSqliteDb } from "./schema-and-seed";

const DAY_LABEL = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function readSqliteTeacherWorkspace(teacherId: string): TeacherWorkspaceSummary {
  const db = getSqliteDb();
  const row = db.prepare(`
    with recursive days(day, day_offset) as (
      select date('now', '+8 hours', '-13 days'), 0
      union all select date(day, '+1 day'), day_offset + 1 from days where day_offset < 13
    ), classes as (
      select id, name from classrooms where teacher_id = ? and not is_archived
    ), members as (
      select distinct e.classroom_id, e.student_id
      from classroom_enrollments e join classes c on c.id = e.classroom_id
    ), students as (
      select distinct student_id from members
    ), submissions as not materialized (
      select s.* from assessment_submissions s join students using (student_id)
    ), quests as not materialized (
      select q.*, coalesce(q.completed_at, q.started_at) as occurred_at
      from student_quest_progress q join students using (student_id)
    ), assessment_metrics as (
      select count(*) as total, round(avg(score_percent)) as average,
        round(100.0 * count(*) filter (where passed) / nullif(count(*), 0)) as pass_rate
      from submissions
    ), class_scores as (
      select c.id, c.name, round(avg(s.score_percent)) as average
      from classes c join members m on m.classroom_id = c.id
      join assessment_submissions s on s.student_id = m.student_id
      group by c.id, c.name
    ), quest_metrics as (
      select status, count(*) as total from quests group by status
    ), events as (
      select submitted_at as occurred_at from submissions
      where datetime(submitted_at) >= datetime('now', '+8 hours', 'start of day', '-13 days', '-8 hours')
      union all
      select occurred_at from quests
      where datetime(occurred_at) >= datetime('now', '+8 hours', 'start of day', '-13 days', '-8 hours')
    ), trend as (
      select date(occurred_at, '+8 hours') as day, count(*) as total
      from events group by 1
    ), recent as (
      select * from (select 'sub-' || id as id, student_id, 'assessment' as kind,
        'Assessment submitted (' || score_percent || '%)' as summary, submitted_at as occurred_at
        from submissions order by submitted_at desc, id desc limit 200)
      union all
      select * from (select 'quest-' || id as id, student_id, 'quest' as kind,
        'Quest ' || replace(status, '_', ' ') || ' (' || xp_earned || ' XP)' as summary, occurred_at
        from quests where occurred_at is not null order by occurred_at desc, id desc limit 200)
      order by occurred_at desc, id desc limit 200
    )
    select json_object(
      'assignedClassesCount', (select count(*) from classes),
      'enrolledStudentsCount', (select count(*) from students),
      'publishedContentCount', (select count(*) from learning_modules where status = 'published'),
      'averageAssessmentPercent', a.average,
      'assessmentSubmissionsCount', a.total,
      'passRatePercent', a.pass_rate,
      'completedQuestsCount', coalesce((select total from quest_metrics where status = 'completed'), 0),
      'scoreByClass', json(coalesce((select json_group_array(json_object('label', name, 'value', average) order by name, id) from class_scores), json('[]'))),
      'questStatusBreakdown', json(coalesce((select json_group_array(json_object('label', status, 'value', total) order by status) from quest_metrics), json('[]'))),
      'activityTrend', json((
        select json_group_array(json_object('label', d.day, 'value', coalesce(t.total, 0)) order by d.day_offset)
        from days d left join trend t on t.day = d.day
      )),
      'recentActivity', json(coalesce((
        select json_group_array(json_object('id', r.id, 'studentName', coalesce(p.full_name, 'Student'),
          'activityType', r.kind, 'summary', r.summary, 'occurredAt', r.occurred_at)
          order by r.occurred_at desc, r.id desc)
        from recent r left join profiles p on p.id = r.student_id
      ), json('[]')))
    ) as summary
    from assessment_metrics a
  `).get(teacherId) as { summary: string } | undefined;

  if (!row) throw new AppError("DATABASE_ERROR", "Failed to load teacher workspace summary.");
  const summary = JSON.parse(row.summary) as TeacherWorkspaceSummary;
  return {
    ...summary,
    activityTrend: summary.activityTrend.map(({ label, value }) => ({
      label: DAY_LABEL.format(new Date(label + "T00:00:00Z")),
      value,
    })),
  };
}
