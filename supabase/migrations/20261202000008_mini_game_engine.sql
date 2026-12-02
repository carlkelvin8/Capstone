-- Educational Mini-Game Engine Migration: Templates, Answer Key Protection & Idempotent Rewards

-- 1. Add 'multiple_choice' template to mini_game_type enum
alter type public.mini_game_type add value if not exists 'multiple_choice';

-- 2. Extend mini_games with passing_score and standalone xp_reward
alter table public.mini_games
  add column if not exists passing_score integer not null default 70 check (passing_score between 0 and 100),
  add column if not exists xp_reward integer not null default 25 check (xp_reward >= 0);

-- 3. Extend student_minigame_attempts to store submitted answers and content version
alter table public.student_minigame_attempts
  add column if not exists answers_json jsonb not null default '{}'::jsonb,
  add column if not exists mini_game_version integer not null default 1;

-- 4. Prevent answer-key leakage: restrict raw mini_games table select (which includes config_json answers)
-- to staff/authors; students receive sanitized payloads via server-side Mini-Game Engine service.
drop policy if exists "mini_games_select_published_or_author" on public.mini_games;

create policy "mini_games_select_staff_only"
on public.mini_games for select to authenticated
using (
  created_by = (select auth.uid())
  or public.current_user_role() in ('admin', 'teacher')
);

-- 5. Idempotency constraint on student_xp_ledger for standalone mini-game rewards
create unique index if not exists uq_xp_ledger_minigame_reward
on public.student_xp_ledger (student_id, source_type, source_id)
where source_type = 'mini_game' and source_id is not null;
