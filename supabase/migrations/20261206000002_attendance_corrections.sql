alter table public.attendance_records
  add column if not exists correction_reason text
  check (correction_reason is null or char_length(correction_reason) <= 300);

-- Do not let authenticated clients delete a marked row and erase its audit trail.
drop policy if exists "attendance_staff_manage_class_records" on public.attendance_records;

create policy "attendance_staff_insert_class_records"
on public.attendance_records for insert to authenticated
with check (
  (
    public.current_user_role() = 'admin'
    or exists (
      select 1 from public.classrooms c
      where c.id = attendance_records.classroom_id
        and c.teacher_id = (select auth.uid())
    )
  )
  and exists (
    select 1 from public.classroom_enrollments ce
    where ce.classroom_id = attendance_records.classroom_id
      and ce.student_id = attendance_records.student_id
  )
  and attendance_records.marked_by = (select auth.uid())
);

create policy "attendance_staff_update_class_records"
on public.attendance_records for update to authenticated
using (
  public.current_user_role() = 'admin'
  or exists (
    select 1 from public.classrooms c
    where c.id = attendance_records.classroom_id
      and c.teacher_id = (select auth.uid())
  )
)
with check (
  (
    public.current_user_role() = 'admin'
    or exists (
      select 1 from public.classrooms c
      where c.id = attendance_records.classroom_id
        and c.teacher_id = (select auth.uid())
    )
  )
  and exists (
    select 1 from public.classroom_enrollments ce
    where ce.classroom_id = attendance_records.classroom_id
      and ce.student_id = attendance_records.student_id
  )
  and attendance_records.marked_by = (select auth.uid())
);

create table if not exists public.attendance_record_history (
  id uuid primary key default gen_random_uuid(),
  attendance_record_id uuid not null references public.attendance_records(id) on delete cascade,
  classroom_id uuid not null references public.classrooms(id) on delete cascade,
  attendance_date date not null,
  student_id uuid not null references public.profiles(id) on delete cascade,
  from_status text not null check (from_status in ('present', 'late', 'absent', 'excused')),
  to_status text not null check (to_status in ('present', 'late', 'absent', 'excused')),
  from_note text not null default '',
  to_note text not null default '',
  correction_reason text not null check (char_length(trim(correction_reason)) between 5 and 300),
  changed_by uuid not null references public.profiles(id) on delete restrict,
  changed_by_name text not null,
  changed_at timestamptz not null default now()
);

alter table public.attendance_record_history
  add column if not exists changed_by_name text not null default 'Teacher';
alter table public.attendance_record_history
  add column if not exists attendance_date date;
update public.attendance_record_history history
set attendance_date = attendance.attendance_date
from public.attendance_records as attendance
where attendance.id = history.attendance_record_id
  and history.attendance_date is null;
alter table public.attendance_record_history
  alter column attendance_date set not null;

create index if not exists attendance_history_record_date_idx
  on public.attendance_record_history (attendance_record_id, changed_at desc);
create index if not exists attendance_history_class_date_idx
  on public.attendance_record_history (classroom_id, attendance_date, changed_at desc);

alter table public.attendance_record_history enable row level security;

create policy "attendance_history_select_class_staff"
on public.attendance_record_history for select to authenticated
using (
  public.current_user_role() = 'admin'
  or exists (
    select 1 from public.classrooms c
    where c.id = attendance_record_history.classroom_id
      and c.teacher_id = (select auth.uid())
  )
);

create or replace function public.record_attendance_correction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status is distinct from new.status or old.note is distinct from new.note then
    if new.correction_reason is null or char_length(trim(new.correction_reason)) < 5 then
      raise exception 'A correction reason of at least 5 characters is required.';
    end if;

    insert into public.attendance_record_history (
      attendance_record_id,
      classroom_id,
      attendance_date,
      student_id,
      from_status,
      to_status,
      from_note,
      to_note,
      correction_reason,
      changed_by,
      changed_by_name
    ) values (
      old.id,
      old.classroom_id,
      old.attendance_date,
      old.student_id,
      old.status,
      new.status,
      old.note,
      new.note,
      trim(new.correction_reason),
      new.marked_by,
      coalesce((
        select p.full_name from public.profiles p where p.id = new.marked_by
      ), 'Teacher')
    );
  end if;
  return new;
end;
$$;

drop trigger if exists attendance_records_record_correction on public.attendance_records;
create trigger attendance_records_record_correction
after update of status, note on public.attendance_records
for each row execute function public.record_attendance_correction();
