-- 2D Playable Characters, Student Character Selections, Boss Characters & Historical Snapshots

-- 1. Playable Characters table
create table if not exists public.playable_characters (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  theme text not null default '',
  description text not null,
  portrait_asset text not null,
  gameplay_asset text not null,
  animation_config jsonb not null default '{}'::jsonb,
  display_scale numeric(4,2) not null default 0.38 check (display_scale > 0 and display_scale <= 2),
  collision_width integer not null default 24 check (collision_width between 12 and 128),
  collision_height integer not null default 34 check (collision_height between 16 and 128),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.playable_characters enable row level security;

create policy "playable_characters_read_authenticated"
on public.playable_characters for select to authenticated
using (true);

create policy "playable_characters_admin_write"
on public.playable_characters for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

-- Seed the 5 MVP playable characters
insert into public.playable_characters (
  slug, name, theme, description, portrait_asset, gameplay_asset, animation_config
) values
(
  'swordsman',
  'Swordsman',
  'Courage and determination',
  'Armed with silver armor, a red cape, and a crystal sword, the Swordsman faces every challenge head-on.',
  '/game/assets/characters/swordsman/portrait.png',
  '/game/assets/characters/swordsman/idle.png',
  '{"animationMode":"procedural","attackType":"sword_slash","victoryType":"sword_raise","effectColor":"#38bdf8"}'::jsonb
),
(
  'mage',
  'Mage',
  'Curiosity and knowledge',
  'Wearing a star-trimmed purple wizard hat and carrying an orb staff, the Mage channels focused energy.',
  '/game/assets/characters/mage/portrait.png',
  '/game/assets/characters/mage/idle.png',
  '{"animationMode":"procedural","attackType":"arcane_orb","victoryType":"arcane_spark","effectColor":"#c084fc"}'::jsonb
),
(
  'archer',
  'Archer',
  'Focus and observation',
  'With a green hood, forest cloak, and keen aim, the Archer spots answers with precision.',
  '/game/assets/characters/archer/portrait.png',
  '/game/assets/characters/archer/idle.png',
  '{"animationMode":"procedural","attackType":"arrow_shot","victoryType":"bow_raise","effectColor":"#22c55e"}'::jsonb
),
(
  'healer',
  'Healer',
  'Support and perseverance',
  'Clad in white and blue robes with golden trim and a radiant staff, the Healer encourages steady growth.',
  '/game/assets/characters/healer/portrait.png',
  '/game/assets/characters/healer/idle.png',
  '{"animationMode":"procedural","attackType":"light_beam","victoryType":"healing_glow","effectColor":"#facc15"}'::jsonb
),
(
  'scholar',
  'Scholar',
  'Intelligence and problem-solving',
  'Wearing a blue academic coat and glasses with a magical tome, the Scholar turns curiosity into mastery.',
  '/game/assets/characters/scholar/portrait.png',
  '/game/assets/characters/scholar/idle.png',
  '{"animationMode":"procedural","attackType":"knowledge_wave","victoryType":"book_glow","effectColor":"#3b82f6"}'::jsonb
)
on conflict (slug) do nothing;

-- 2. Student Character Selection persistence
create table if not exists public.student_character_selections (
  student_id uuid primary key references public.profiles (id) on delete cascade,
  character_id uuid not null references public.playable_characters (id) on delete restrict,
  selected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_student_character_selections_char
on public.student_character_selections (character_id);

alter table public.student_character_selections enable row level security;

create policy "character_selections_read_own_or_staff"
on public.student_character_selections for select to authenticated
using (
  student_id = (select auth.uid())
  or public.current_user_role() in ('admin', 'teacher')
);

create policy "character_selections_insert_own"
on public.student_character_selections for insert to authenticated
with check (
  student_id = (select auth.uid())
  and exists (
    select 1 from public.playable_characters pc
    where pc.id = character_id and pc.is_active = true
  )
);

create policy "character_selections_update_own"
on public.student_character_selections for update to authenticated
using (student_id = (select auth.uid()))
with check (
  student_id = (select auth.uid())
  and exists (
    select 1 from public.playable_characters pc
    where pc.id = character_id and pc.is_active = true
  )
);

-- 3. Boss Characters table
create table if not exists public.boss_characters (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null,
  subject_id uuid references public.subjects (id) on delete set null,
  game_map_id uuid references public.game_maps (id) on delete set null,
  portrait_asset text not null,
  gameplay_asset text not null,
  animation_config jsonb not null default '{}'::jsonb,
  visual_effect_type text not null default 'blue_math_energy',
  default_visual_health integer not null default 100 check (default_visual_health between 10 and 1000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_boss_characters_subject on public.boss_characters (subject_id);
create index if not exists idx_boss_characters_world on public.boss_characters (game_map_id);
create index if not exists idx_boss_characters_active on public.boss_characters (is_active);

alter table public.boss_characters enable row level security;

create policy "boss_characters_read_authenticated"
on public.boss_characters for select to authenticated
using (true);

create policy "boss_characters_admin_write"
on public.boss_characters for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

-- Seed the 3 MVP boss characters (associating configurable subjects if present)
insert into public.boss_characters (
  slug, name, description, subject_id, portrait_asset, gameplay_asset,
  animation_config, visual_effect_type, default_visual_health, is_active
)
values
(
  'knowledge-golem',
  'Knowledge Golem',
  'A mossy stone guardian etched with glowing blue mathematical symbols and an open knowledge core.',
  (select id from public.subjects where code = 'MATH' limit 1),
  '/game/assets/bosses/knowledge-golem/portrait.png',
  '/game/assets/bosses/knowledge-golem/idle.png',
  '{"animationMode":"procedural","effectColor":"#38bdf8","defeatEffect":"stone_energy_fade"}'::jsonb,
  'blue_math_energy',
  100,
  true
),
(
  'eco-titan',
  'Eco Titan',
  'A towering forest guardian crafted from living bark, leaves, wildflowers, and emerald natural energy.',
  (select id from public.subjects where code = 'SCI' limit 1),
  '/game/assets/bosses/eco-titan/portrait.png',
  '/game/assets/bosses/eco-titan/idle.png',
  '{"animationMode":"procedural","effectColor":"#22c55e","defeatEffect":"falling_leaves_fade"}'::jsonb,
  'nature_leaf_energy',
  100,
  true
),
(
  'grammar-wyrm',
  'Grammar Wyrm',
  'A mystical purple dragon guarding an enchanted tome of vocabulary, grammar, and reading mastery.',
  (select id from public.subjects where code = 'ENG' limit 1),
  '/game/assets/bosses/grammar-wyrm/portrait.png',
  '/game/assets/bosses/grammar-wyrm/idle.png',
  '{"animationMode":"procedural","effectColor":"#c084fc","defeatEffect":"arcane_pages_fade"}'::jsonb,
  'purple_arcane_letters',
  100,
  true
)
on conflict (slug) do nothing;

-- 4. Link assessments & historical snapshots to Boss & Character selections
alter table public.assessments
  add column if not exists boss_character_id uuid references public.boss_characters (id) on delete set null;

create index if not exists idx_assessments_boss_character on public.assessments (boss_character_id);

alter table public.assessment_sessions
  add column if not exists character_id_snapshot uuid,
  add column if not exists character_slug_snapshot text,
  add column if not exists character_name_snapshot text,
  add column if not exists boss_character_id_snapshot uuid,
  add column if not exists boss_slug_snapshot text,
  add column if not exists boss_asset_snapshot text,
  add column if not exists boss_effect_snapshot text;

alter table public.assessment_submissions
  add column if not exists character_slug_snapshot text,
  add column if not exists boss_slug_snapshot text;
