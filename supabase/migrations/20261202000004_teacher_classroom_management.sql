-- Teacher Portal & Classroom Management Migration

-- 1. Explicit teacher enrollment authorization flag on classrooms
alter table public.classrooms
  add column if not exists allow_teacher_enrollment boolean not null default false;

-- 2. Classroom learning assignments (modules, quests, assessments)
create table if not exists public.classroom_assignments (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  module_id uuid references public.learning_modules (id) on delete cascade,
  quest_id uuid references public.quests (id) on delete cascade,
  assessment_id uuid references public.assessments (id) on delete cascade,
  assigned_by uuid not null references public.profiles (id) on delete restrict,
  due_at timestamptz,
  created_at timestamptz not null default now(),
  constraint chk_assignment_target check (
    num_nonnulls(module_id, quest_id, assessment_id) = 1
  )
);

create index if not exists idx_classroom_assignments_classroom on public.classroom_assignments (classroom_id);
create index if not exists idx_classroom_assignments_module on public.classroom_assignments (module_id);
create index if not exists idx_classroom_assignments_quest on public.classroom_assignments (quest_id);
create index if not exists idx_classroom_assignments_assessment on public.classroom_assignments (assessment_id);

alter table public.classroom_assignments enable row level security;

create policy "classroom_assignments_select_authorized"
on public.classroom_assignments for select to authenticated
using (
  public.current_user_role() = 'admin'
  or exists (
    select 1 from public.classrooms c
    where c.id = classroom_id and c.teacher_id = (select auth.uid())
  )
  or exists (
    select 1 from public.classroom_enrollments ce
    where ce.classroom_id = classroom_id and ce.student_id = (select auth.uid())
  )
);

create policy "classroom_assignments_write_owner_or_admin"
on public.classroom_assignments for all to authenticated
using (
  public.current_user_role() = 'admin'
  or exists (
    select 1 from public.classrooms c
    where c.id = classroom_id and c.teacher_id = (select auth.uid())
  )
)
with check (
  public.current_user_role() = 'admin'
  or exists (
    select 1 from public.classrooms c
    where c.id = classroom_id and c.teacher_id = (select auth.uid())
  )
);

-- 3. Tighten classroom_enrollments write access for explicitly authorized teachers
drop policy if exists "enrollments_student_join_or_teacher_manage" on public.classroom_enrollments;

create policy "enrollments_insert_authorized"
on public.classroom_enrollments for insert to authenticated
with check (
  public.current_user_role() = 'admin'
  or student_id = (select auth.uid())
  or exists (
    select 1 from public.classrooms c
    where c.id = classroom_id
      and c.teacher_id = (select auth.uid())
      and c.allow_teacher_enrollment = true
  )
);

create policy "enrollments_delete_authorized"
on public.classroom_enrollments for delete to authenticated
using (
  public.current_user_role() = 'admin'
  or exists (
    select 1 from public.classrooms c
    where c.id = classroom_id
      and c.teacher_id = (select auth.uid())
      and c.allow_teacher_enrollment = true
  )
);
