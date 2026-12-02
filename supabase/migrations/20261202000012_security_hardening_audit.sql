-- Security Hardening Audit Migration:
-- Closes direct student self-enrollment bypass in classroom_enrollments RLS
-- and provides controlled SECURITY DEFINER join-by-code enrollment RPC.

drop policy if exists "enrollments_insert_authorized" on public.classroom_enrollments;

-- Direct inserts permitted ONLY for admins or the classroom's assigned teacher (when authorized)
create policy "enrollments_insert_authorized"
on public.classroom_enrollments for insert to authenticated
with check (
  public.current_user_role() = 'admin'
  or exists (
    select 1 from public.classrooms c
    where c.id = classroom_id
      and c.teacher_id = (select auth.uid())
      and c.allow_teacher_enrollment = true
  )
);

-- Controlled student join by classroom join_code (cannot enroll by guessing classroom UUIDs)
create or replace function public.join_classroom_by_code(
  p_join_code text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_role public.user_role := public.current_user_role();
  v_classroom_id uuid;
begin
  if v_user_id is null then
    raise exception 'UNAUTHORIZED: Authentication is required.';
  end if;

  if v_role <> 'student' then
    raise exception 'FORBIDDEN: Only students can join classrooms via join code.';
  end if;

  select id into v_classroom_id
  from public.classrooms
  where join_code = upper(trim(coalesce(p_join_code, '')))
    and is_archived = false;

  if not found then
    raise exception 'NOT_FOUND: Invalid or archived classroom join code.';
  end if;

  insert into public.classroom_enrollments (classroom_id, student_id)
  values (v_classroom_id, v_user_id)
  on conflict (classroom_id, student_id) do nothing;

  return v_classroom_id;
end;
$$;
