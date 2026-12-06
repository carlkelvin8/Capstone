-- Stable keyset ordering for date-filtered teacher reports and student history.
drop index if exists public.attendance_class_date_idx;
drop index if exists public.attendance_student_date_idx;
create index if not exists attendance_class_date_id_idx
  on public.attendance_records (classroom_id, attendance_date desc, id desc) include (status);
create index if not exists attendance_student_date_id_idx
  on public.attendance_records (student_id, attendance_date desc, id desc) include (status);

create or replace function public.get_attendance_report_summary(
  p_classroom_ids uuid[],
  p_from_date date,
  p_to_date date
)
returns table (
  record_count bigint,
  present_count bigint,
  late_count bigint,
  absent_count bigint,
  excused_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $function$
  select count(*)::bigint,
    count(*) filter (where ar.status = 'present')::bigint,
    count(*) filter (where ar.status = 'late')::bigint,
    count(*) filter (where ar.status = 'absent')::bigint,
    count(*) filter (where ar.status = 'excused')::bigint
  from public.attendance_records as ar
  where ar.classroom_id = any(coalesce(p_classroom_ids, array[]::uuid[]))
    and ar.attendance_date between p_from_date and p_to_date;
$function$;

create or replace function public.get_student_attendance_summary(p_student_id uuid)
returns table (
  record_count bigint,
  present_count bigint,
  late_count bigint,
  absent_count bigint,
  excused_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $function$
  select count(*)::bigint,
    count(*) filter (where ar.status = 'present')::bigint,
    count(*) filter (where ar.status = 'late')::bigint,
    count(*) filter (where ar.status = 'absent')::bigint,
    count(*) filter (where ar.status = 'excused')::bigint
  from public.attendance_records as ar
  where ar.student_id = p_student_id
    and p_student_id = (select auth.uid());
$function$;

create or replace function public.get_attendance_correction_summary(p_record_ids uuid[])
returns table (
  attendance_record_id uuid,
  correction_count bigint,
  id uuid,
  classroom_id uuid,
  student_id uuid,
  attendance_date date,
  from_status text,
  to_status text,
  from_note text,
  to_note text,
  correction_reason text,
  changed_by uuid,
  changed_by_name text,
  changed_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $function$
  with requested as (
    select distinct unnest(coalesce(p_record_ids, array[]::uuid[])) as record_id
  ), counts as (
    select h.attendance_record_id, count(*)::bigint as correction_count
    from public.attendance_record_history h
    join requested r on r.record_id = h.attendance_record_id
    group by h.attendance_record_id
  ), latest as (
    select distinct on (h.attendance_record_id)
      h.attendance_record_id, h.id, h.classroom_id, h.student_id, h.attendance_date,
      h.from_status, h.to_status, h.from_note, h.to_note, h.correction_reason,
      h.changed_by, h.changed_by_name, h.changed_at
    from public.attendance_record_history h
    join requested r on r.record_id = h.attendance_record_id
    order by h.attendance_record_id, h.changed_at desc, h.id asc
  )
  select counts.attendance_record_id, counts.correction_count, latest.id,
    latest.classroom_id, latest.student_id, latest.attendance_date,
    latest.from_status, latest.to_status, latest.from_note, latest.to_note,
    latest.correction_reason, latest.changed_by, latest.changed_by_name, latest.changed_at
  from counts join latest using (attendance_record_id);
$function$;

revoke all on function public.get_attendance_report_summary(uuid[], date, date) from public, anon;
grant execute on function public.get_attendance_report_summary(uuid[], date, date) to authenticated;
revoke all on function public.get_student_attendance_summary(uuid) from public, anon;
grant execute on function public.get_student_attendance_summary(uuid) to authenticated;
revoke all on function public.get_attendance_correction_summary(uuid[]) from public, anon;
grant execute on function public.get_attendance_correction_summary(uuid[]) to authenticated;
