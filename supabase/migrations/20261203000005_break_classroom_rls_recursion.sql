-- Break the circular RLS dependency between classrooms and classroom_enrollments.
-- The security-definer helper performs only an authenticated user's own enrollment
-- lookup, with a fixed search path and limited execute privileges.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_student_enrolled_in_classroom(
  p_classroom_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.classroom_enrollments as enrollment
    where enrollment.classroom_id = p_classroom_id
      and enrollment.student_id = (select auth.uid())
      and (select auth.uid()) is not null
  );
$$;

revoke all on function private.is_student_enrolled_in_classroom(uuid)
  from public, anon;
grant execute on function private.is_student_enrolled_in_classroom(uuid)
  to authenticated;

drop policy if exists "classrooms_select_authorized" on public.classrooms;
create policy "classrooms_select_authorized"
on public.classrooms for select to authenticated
using (
  public.current_user_role() = 'admin'
  or teacher_id = (select auth.uid())
  or (
    public.current_user_role() = 'student'
    and (select private.is_student_enrolled_in_classroom(classrooms.id))
  )
);

drop policy if exists "enrollments_select_authorized"
  on public.classroom_enrollments;
create policy "enrollments_select_authorized"
on public.classroom_enrollments for select to authenticated
using (
  student_id = (select auth.uid())
  or public.current_user_role() = 'admin'
  or exists (
    select 1
    from public.classrooms as classroom
    where classroom.id = classroom_enrollments.classroom_id
      and classroom.teacher_id = (select auth.uid())
  )
);
