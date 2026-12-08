-- A checkpoint or retry updates updated_at and moves the job behind waiting jobs.
create index attendance_export_jobs_turn_idx
  on public.attendance_export_jobs (updated_at, id)
  where status in ('queued', 'processing');

drop index public.attendance_export_jobs_queue_idx;

create index attendance_export_jobs_teacher_history_idx
  on public.attendance_export_jobs (teacher_id, created_at desc, id desc)
  where status in ('completed', 'failed');

create index attendance_export_jobs_teacher_active_idx
  on public.attendance_export_jobs (teacher_id, created_at desc, id desc)
  where status in ('queued', 'processing');

create or replace function public.claim_attendance_export_job()
returns table (
  id uuid,
  teacher_id uuid,
  classroom_id uuid,
  from_date date,
  to_date date,
  cursor_date date,
  cursor_id uuid,
  chunk_count integer
)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Service role required.' using errcode = '42501';
  end if;

  return query
  with candidate as (
    select j.id
    from public.attendance_export_jobs j
    where j.status in ('queued', 'processing')
      and (j.status = 'queued' or j.updated_at < now() - interval '10 minutes')
    order by j.updated_at, j.id
    for update skip locked
    limit 1
  ), claimed as (
    update public.attendance_export_jobs j
    set status = 'processing', attempt_count = j.attempt_count + 1,
        started_at = coalesce(j.started_at, now()), updated_at = now(), error_message = null
    from candidate c
    where j.id = c.id
    returning j.*
  )
  select c.id, c.teacher_id, c.classroom_id, c.from_date, c.to_date,
    c.cursor_date, c.cursor_id, c.chunk_count
  from claimed c;
end;
$function$;

create function public.list_attendance_export_jobs(
  p_before_at timestamptz default null,
  p_before_id uuid default null
)
returns table (
  id uuid,
  classroom_name text,
  from_date date,
  to_date date,
  status text,
  row_count bigint,
  created_at timestamptz,
  expires_at timestamptz,
  error_message text
)
language sql
stable
security invoker
set search_path = ''
as $function$
  with actor as (
    select id from public.profiles
    where id = (select auth.uid()) and role = 'teacher' and is_active
  ), visible as (
    (
      select j.* from public.attendance_export_jobs j join actor on actor.id = j.teacher_id
      where j.status in ('queued', 'processing')
      order by j.created_at desc, j.id desc
    )
    union all
    (
      select j.* from public.attendance_export_jobs j join actor on actor.id = j.teacher_id
      where j.status in ('completed', 'failed')
        and (
          (j.status = 'completed' and j.expires_at > now())
          or (j.status = 'failed' and j.updated_at > now() - interval '24 hours')
        )
        and (
          (p_before_at is null and p_before_id is null)
          or (j.created_at, j.id) < (p_before_at, p_before_id)
        )
      order by j.created_at desc, j.id desc
      limit 11
    )
  )
  select j.id,
         case when j.classroom_id is null then 'All my classes' else coalesce(c.name, 'Class') end,
         j.from_date, j.to_date, j.status, j.row_count, j.created_at, j.expires_at, j.error_message
  from visible j
  left join public.classrooms c on c.id = j.classroom_id and c.teacher_id = j.teacher_id
  order by j.created_at desc, j.id desc;
$function$;

revoke all on function public.list_attendance_export_jobs(timestamptz, uuid) from public, anon;
grant execute on function public.list_attendance_export_jobs(timestamptz, uuid) to authenticated;
