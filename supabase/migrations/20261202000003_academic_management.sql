-- Academic Management Schema Extensions & Configurable Initial Data

-- 1. Extend grade_levels
alter table public.grade_levels
  add column if not exists description text,
  add column if not exists is_active boolean not null default true;

-- 2. Extend subjects
alter table public.subjects
  add column if not exists is_active boolean not null default true;

-- 3. Many-to-many relationship between subjects and grade_levels
create table if not exists public.subject_grade_levels (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  grade_level_id uuid not null references public.grade_levels (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (subject_id, grade_level_id)
);

create index if not exists idx_subject_grade_levels_subject on public.subject_grade_levels (subject_id);
create index if not exists idx_subject_grade_levels_grade on public.subject_grade_levels (grade_level_id);

alter table public.subject_grade_levels enable row level security;

create policy "subject_grade_levels_read_all"
on public.subject_grade_levels for select to authenticated using (true);

create policy "subject_grade_levels_admin_write"
on public.subject_grade_levels for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

-- 4. Extend game_maps (Game World Management)
alter table public.game_maps
  add column if not exists description text,
  add column if not exists subject_id uuid references public.subjects (id) on delete set null,
  add column if not exists map_template text not null default 'orthogonal-2d',
  add column if not exists assets_json jsonb not null default '{}'::jsonb,
  add column if not exists is_active boolean not null default true,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_game_maps_subject_id on public.game_maps (subject_id);

create policy "game_maps_admin_write"
on public.game_maps for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

-- 5. Configurable initial examples (editable/deactivatable via Admin UI)
insert into public.school_years (label, starts_on, ends_on, is_current)
values ('2026-2027', '2026-08-01', '2027-05-31', true)
on conflict (label) do nothing;

insert into public.grade_levels (code, name, description, sort_order, is_active)
values
  ('G4', 'Grade 4', 'Upper elementary foundational curriculum', 4, true),
  ('G5', 'Grade 5', 'Intermediate elementary curriculum', 5, true),
  ('G6', 'Grade 6', 'Elementary capstone and pre-secondary readiness', 6, true)
on conflict (code) do nothing;

insert into public.subjects (code, name, description, is_active)
values
  ('MATH', 'Mathematics', 'Foundational arithmetic, fractions, geometry, and problem solving', true),
  ('SCI', 'Science', 'Earth, life, and physical sciences with inquiry-based quests', true),
  ('ENG', 'English', 'Reading comprehension, grammar, vocabulary, and communication', true)
on conflict (code) do nothing;

insert into public.game_maps (slug, title, description, tiled_map_path, map_template, spawn_x, spawn_y, is_active)
values (
  'starter-meadow',
  'Starter Meadow',
  'Default 2D learning meadow with quest beacons and safe exploration boundaries.',
  '/maps/starter-meadow.json',
  'orthogonal-2d',
  3,
  5,
  true
)
on conflict (slug) do nothing;
