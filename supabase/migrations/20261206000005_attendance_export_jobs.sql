create table if not exists public.attendance_export_jobs (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  classroom_id uuid references public.classrooms(id) on delete cascade,
  from_date date not null,
  to_date date not null,
  snapshot_at timestamptz not null default now(),
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'completed', 'failed')),
  cursor_date date,
  cursor_id uuid,
  row_count bigint not null default 0 check (row_count >= 0),
  chunk_count integer not null default 0 check (chunk_count >= 0),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  failure_count integer not null default 0 check (failure_count >= 0),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  expires_at timestamptz,
  constraint attendance_export_jobs_valid_range check (
    from_date <= to_date and to_date - from_date <= 366
  ),
  constraint attendance_export_jobs_cursor_pair check (
    (cursor_date is null) = (cursor_id is null)
  )
);

create index if not exists attendance_export_jobs_queue_idx
  on public.attendance_export_jobs (created_at, id)
  where status = 'queued';
create index if not exists attendance_export_jobs_expiry_idx
  on public.attendance_export_jobs (expires_at)
  where status = 'completed';

alter table public.attendance_export_jobs enable row level security;
create policy attendance_export_jobs_read_own
  on public.attendance_export_jobs for select to authenticated
  using (teacher_id = (select auth.uid()));
grant select on public.attendance_export_jobs to authenticated;
revoke insert, update, delete, truncate, references, trigger
  on public.attendance_export_jobs from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attendance-exports', 'attendance-exports', false, 10485760, array['text/csv'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.enqueue_attendance_export(
  p_classroom_id uuid,
  p_from_date date,
  p_to_date date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_job_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = v_user_id and p.role = 'teacher' and p.is_active = true
  ) then
    raise exception 'Only active teachers can export attendance.' using errcode = '42501';
  end if;
  -- Serialize per-teacher enqueues so concurrent requests cannot bypass the
  -- three-active-job limit below.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('attendance_export:' || v_user_id::text, 0)
  );
  if p_from_date is null or p_to_date is null
     or p_from_date > p_to_date
     or p_to_date > (now() at time zone 'Asia/Manila')::date
     or p_to_date - p_from_date > 366 then
    raise exception 'Choose a valid date range of one year or less.' using errcode = '22023';
  end if;
  if p_classroom_id is not null and not exists (
    select 1 from public.classrooms c
    where c.id = p_classroom_id and c.teacher_id = v_user_id
  ) then
    raise exception 'You can only export attendance from your own classes.' using errcode = '42501';
  end if;
  if (select count(*) from public.attendance_export_jobs j
      where j.teacher_id = v_user_id and j.status in ('queued', 'processing')) >= 3 then
    raise exception 'You already have three attendance exports in progress.' using errcode = '53300';
  end if;

  insert into public.attendance_export_jobs (teacher_id, classroom_id, from_date, to_date)
  values (v_user_id, p_classroom_id, p_from_date, p_to_date)
  returning id into v_job_id;
  return v_job_id;
end;
$function$;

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
    where j.status = 'queued'
       or (j.status = 'processing' and j.updated_at < now() - interval '10 minutes')
    order by j.created_at, j.id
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

create or replace function public.get_attendance_export_chunk(
  p_job_id uuid,
  p_limit integer default 501
)
returns table (
  id uuid,
  classroom_id uuid,
  student_id uuid,
  attendance_date date,
  status text,
  note text,
  marked_by uuid,
  created_at timestamptz,
  updated_at timestamptz,
  classroom_name text,
  subject_name text,
  student_name text,
  marked_by_name text,
  correction_count bigint,
  last_changed_at timestamptz,
  last_changed_by_name text,
  last_from_status text,
  last_to_status text,
  last_correction_reason text
)
language sql
stable
security definer
set search_path = ''
as $function$
  select ar.id, ar.classroom_id, ar.student_id, ar.attendance_date, ar.status,
    ar.note, ar.marked_by, ar.created_at, ar.updated_at, c.name,
    coalesce(s.name, 'Class'), student.full_name, marker.full_name,
    correction_count.cnt, latest.changed_at, latest.changed_by_name,
    latest.from_status, latest.to_status, latest.correction_reason
  from public.attendance_export_jobs j
  join public.profiles actor on actor.id = j.teacher_id
    and actor.role = 'teacher' and actor.is_active = true
  join public.classrooms c on c.teacher_id = j.teacher_id
    and (j.classroom_id is null or c.id = j.classroom_id)
  join public.attendance_records ar on ar.classroom_id = c.id
    and ar.attendance_date between j.from_date and j.to_date
  join public.profiles student on student.id = ar.student_id
  join public.profiles marker on marker.id = ar.marked_by
  left join public.subjects s on s.id = c.subject_id
  left join lateral (
    select count(*)::bigint as cnt
    from public.attendance_record_history h
    where h.attendance_record_id = ar.id
  ) correction_count on true
  left join lateral (
    select h.changed_at, h.changed_by_name, h.from_status, h.to_status, h.correction_reason
    from public.attendance_record_history h
    where h.attendance_record_id = ar.id
    order by h.changed_at desc, h.id asc
    limit 1
  ) latest on true
  where j.id = p_job_id and j.status = 'processing'
    and coalesce((select auth.role()), '') = 'service_role'
    and ar.created_at <= j.snapshot_at
    and (j.cursor_date is null or ar.attendance_date < j.cursor_date
      or (ar.attendance_date = j.cursor_date and ar.id < j.cursor_id))
  order by ar.attendance_date desc, ar.id desc
  limit least(greatest(coalesce(p_limit, 501), 1), 501);
$function$;

create or replace function public.advance_attendance_export_job(
  p_job_id uuid,
  p_cursor_date date,
  p_cursor_id uuid,
  p_row_count integer,
  p_chunk_written boolean,
  p_complete boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Service role required.' using errcode = '42501';
  end if;
  if p_row_count < 0 or (p_row_count > 0 and (p_cursor_date is null or p_cursor_id is null)) then
    raise exception 'Invalid export checkpoint.' using errcode = '22023';
  end if;

  update public.attendance_export_jobs j
  set cursor_date = coalesce(p_cursor_date, j.cursor_date),
      cursor_id = coalesce(p_cursor_id, j.cursor_id),
      row_count = j.row_count + p_row_count,
      chunk_count = j.chunk_count + case when p_chunk_written then 1 else 0 end,
      status = case when p_complete then 'completed' else 'queued' end,
      completed_at = case when p_complete then now() else null end,
      expires_at = case when p_complete then now() + interval '24 hours' else null end,
      updated_at = now()
  where j.id = p_job_id and j.status = 'processing';
  if not found then
    raise exception 'Export job is no longer processing.' using errcode = '40001';
  end if;
end;
$function$;

create or replace function public.fail_attendance_export_job(
  p_job_id uuid,
  p_error_message text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Service role required.' using errcode = '42501';
  end if;
  update public.attendance_export_jobs j
  set failure_count = j.failure_count + 1,
      status = case when j.failure_count + 1 >= 5 then 'failed' else 'queued' end,
      error_message = case when j.failure_count + 1 >= 5
        then left(coalesce(p_error_message, 'Export failed.'), 300) else null end,
      updated_at = now()
  where j.id = p_job_id and j.status = 'processing';
end;
$function$;

revoke all on function public.enqueue_attendance_export(uuid, date, date) from public, anon;
grant execute on function public.enqueue_attendance_export(uuid, date, date) to authenticated;
revoke all on function public.claim_attendance_export_job() from public, anon, authenticated;
grant execute on function public.claim_attendance_export_job() to service_role;
revoke all on function public.get_attendance_export_chunk(uuid, integer) from public, anon, authenticated;
grant execute on function public.get_attendance_export_chunk(uuid, integer) to service_role;
revoke all on function public.advance_attendance_export_job(uuid, date, uuid, integer, boolean, boolean) from public, anon, authenticated;
grant execute on function public.advance_attendance_export_job(uuid, date, uuid, integer, boolean, boolean) to service_role;
revoke all on function public.fail_attendance_export_job(uuid, text) from public, anon, authenticated;
grant execute on function public.fail_attendance_export_job(uuid, text) to service_role;
