create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references public.classrooms(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  attendance_date date not null,
  status text not null check (status in ('present', 'late', 'absent', 'excused')),
  note text not null default '' check (char_length(note) <= 300),
  marked_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint attendance_once_per_student_day unique (classroom_id, student_id, attendance_date)
);

create index if not exists attendance_class_date_idx
  on public.attendance_records (classroom_id, attendance_date, student_id);
create index if not exists attendance_student_date_idx
  on public.attendance_records (student_id, attendance_date desc);

alter table public.attendance_records enable row level security;

create policy "attendance_select_self_or_class_staff"
on public.attendance_records for select to authenticated
using (
  student_id = (select auth.uid())
  or public.current_user_role() = 'admin'
  or exists (
    select 1 from public.classrooms c
    where c.id = attendance_records.classroom_id
      and c.teacher_id = (select auth.uid())
  )
);

create policy "attendance_staff_manage_class_records"
on public.attendance_records for all to authenticated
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

create or replace function public.set_attendance_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists attendance_records_updated_at on public.attendance_records;
create trigger attendance_records_updated_at
before update on public.attendance_records
for each row execute function public.set_attendance_updated_at();
