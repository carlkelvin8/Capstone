create table public.class_updates (
 id uuid primary key default gen_random_uuid(), classroom_id uuid references public.classrooms(id) on delete cascade,
 author_id uuid not null references public.profiles(id), kind text not null check(kind in ('announcement','quest','assessment','goal','event')),
 title text not null check(length(title) between 3 and 120), body text not null default '', target_id uuid,
 starts_at timestamptz, ends_at timestamptz, amount integer not null default 1 check(amount between 1 and 1000000), created_at timestamptz not null default now(),
 check(ends_at is null or starts_at is null or ends_at > starts_at),
 check((kind in ('quest','assessment') and target_id is not null and classroom_id is not null) or (kind not in ('quest','assessment') and target_id is null)),
 check(kind <> 'event' or (classroom_id is null and amount between 1 and 3 and starts_at is not null and ends_at is not null)),
 check(kind <> 'goal' or (classroom_id is not null and starts_at is not null and ends_at is not null))
);
create index class_updates_class on public.class_updates(classroom_id, created_at);
create unique index class_updates_mission_once on public.class_updates(classroom_id,kind,target_id) where kind in ('quest','assessment');
create index class_updates_target on public.class_updates(kind,target_id);
alter table public.class_updates enable row level security;
create policy class_updates_read on public.class_updates for select to authenticated using (
 classroom_id is null or public.current_user_role()='admin' or exists(select 1 from public.classrooms c where c.id=classroom_id and c.teacher_id=(select auth.uid())) or exists(select 1 from public.classroom_enrollments e where e.classroom_id=class_updates.classroom_id and e.student_id=(select auth.uid())));
create policy class_updates_write on public.class_updates for all to authenticated using (
 public.current_user_role()='admin' or (author_id=(select auth.uid()) and classroom_id is not null and exists(select 1 from public.classrooms c where c.id=classroom_id and c.teacher_id=(select auth.uid()))))
 with check(author_id=(select auth.uid()) and (public.current_user_role()='admin' or (classroom_id is not null and kind<>'event' and exists(select 1 from public.classrooms c where c.id=classroom_id and c.teacher_id=(select auth.uid())))));
create table public.question_bank (
 id uuid primary key default gen_random_uuid(), author_id uuid not null references public.profiles(id), subject_id uuid not null references public.subjects(id),
 topic text not null, difficulty text not null check(difficulty in ('easy','medium','hard')), prompt text not null,
 options_json jsonb not null check(jsonb_array_length(options_json) between 2 and 6), correct_index integer not null check(correct_index >= 0 and correct_index < jsonb_array_length(options_json)), explanation text not null default '', created_at timestamptz not null default now()
);
create index question_bank_author_filter on public.question_bank(author_id,subject_id,difficulty);
alter table public.question_bank enable row level security;
create policy question_bank_staff on public.question_bank for all to authenticated using(author_id=(select auth.uid()) or public.current_user_role()='admin') with check(public.current_user_role() in ('teacher','admin') and (author_id=(select auth.uid()) or public.current_user_role()='admin'));
create table public.quiz_blueprints (
 id uuid primary key default gen_random_uuid(), assessment_id uuid not null unique references public.assessments(id) on delete cascade,
 author_id uuid not null references public.profiles(id), question_ids jsonb not null, question_count integer not null check(question_count between 1 and 50), created_at timestamptz not null default now()
);
alter table public.quiz_blueprints enable row level security;
create policy quiz_blueprints_staff on public.quiz_blueprints for all to authenticated using(author_id=(select auth.uid()) or public.current_user_role()='admin') with check(author_id=(select auth.uid()) and public.current_user_role() in ('teacher','admin'));

create table public.practice_sessions (
 id uuid primary key default gen_random_uuid(), student_id uuid not null references public.profiles(id), mini_game_id uuid not null references public.mini_games(id) on delete cascade,
 config_json jsonb not null, created_at timestamptz not null default now()
);
create index practice_sessions_student_game on public.practice_sessions(student_id,mini_game_id,created_at);
alter table public.practice_sessions enable row level security;
-- Snapshots contain answer keys: only server service-role clients access them.
