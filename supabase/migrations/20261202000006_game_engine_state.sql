-- Game Engine Saved Player State Migration

create table if not exists public.student_world_states (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  world_id uuid not null references public.game_maps (id) on delete cascade,
  player_x integer not null default 96,
  player_y integer not null default 192,
  active_quest_id uuid references public.quests (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (student_id, world_id)
);

create index if not exists idx_student_world_states_lookup
on public.student_world_states (student_id, world_id);

alter table public.student_world_states enable row level security;

create policy "student_world_states_own_only"
on public.student_world_states for all to authenticated
using (student_id = (select auth.uid()))
with check (student_id = (select auth.uid()));
