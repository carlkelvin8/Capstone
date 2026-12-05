insert into public.playable_characters (
  slug, name, theme, description, portrait_asset, gameplay_asset,
  animation_config, display_scale, collision_width, collision_height
) values (
  'carl-manahan',
  'Carl Manahan',
  'AI Drone Specialist',
  'A tech-savvy learner who uses AI drones to solve problems, explore, and overcome challenges.',
  '/game/assets/characters/carl-manahan/portrait.png',
  '/game/assets/characters/carl-manahan/idle.png',
  '{"animationMode":"procedural","effectColor":"#38bdf8"}'::jsonb,
  0.38, 24, 34
)
on conflict (slug) do nothing;
