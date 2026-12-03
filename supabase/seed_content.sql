-- Seeds one published fraction learning path after a real admin profile exists.
-- This intentionally does not create demo Auth users or shared demo passwords.
-- Run from the Supabase SQL Editor after creating/promoting an admin profile.

do $seed$
declare
  v_admin_id uuid;
  v_subject_id uuid;
  v_grade_id uuid;
  v_map_id uuid;
  v_boss_id uuid;
begin
  select id into v_admin_id
  from public.profiles
  where role = 'admin'
  order by created_at, id
  limit 1;

  select id into v_subject_id from public.subjects where code = 'MATH';
  select id into v_grade_id from public.grade_levels where code = 'G5';
  select id into v_map_id from public.game_maps where slug = 'starter-meadow';
  select id into v_boss_id from public.boss_characters where slug = 'knowledge-golem';

  if v_admin_id is null then
    raise exception 'Create a real Supabase Auth user and promote its profile to admin before seeding authored content.';
  end if;
  if v_subject_id is null or v_grade_id is null or v_map_id is null or v_boss_id is null then
    raise exception 'Required baseline reference data is missing; apply Supabase migrations first.';
  end if;

  insert into public.learning_modules (
    id, title, summary, subject_id, grade_level_id, game_map_id, author_id,
    is_published, status, objectives, version, created_at, updated_at
  ) values (
    '99999999-9999-4999-8999-999999999901',
    'Fractions & Equivalent Parts',
    'Learn how numerators, denominators, and equivalent fractions work in everyday problems.',
    v_subject_id, v_grade_id, v_map_id, v_admin_id,
    true, 'published',
    array['Identify numerators and denominators in visual models', 'Recognize simple equivalent fractions like 1/2 and 2/4'],
    1, now(), now()
  ) on conflict (id) do nothing;

  insert into public.lessons (
    id, module_id, title, body_markdown, instructions, resource_urls,
    order_index, estimated_minutes, status, author_id, version, created_at
  ) values (
    '99999999-9999-4999-8999-999999999902',
    '99999999-9999-4999-8999-999999999901',
    'Understanding Equal Parts',
    E'A **fraction** represents equal parts of a whole.\n\n- The **numerator** (top number) counts how many equal parts are selected.\n- The **denominator** (bottom number) shows how many equal parts make one whole.\n\nFor example, **1/2** means 1 out of 2 equal parts, which has the exact same value as **2/4**!',
    'Read the fraction guide and mark the lesson complete when ready.',
    array[]::text[], 1, 10, 'published', v_admin_id, 1, now()
  ) on conflict (id) do nothing;

  insert into public.mini_games (
    id, title, game_type, lesson_id, instructions, passing_score, xp_reward,
    config_json, status, created_by, version, created_at
  ) values (
    '99999999-9999-4999-8999-999999999903',
    'Fraction Builder Sprint', 'quiz_battle',
    '99999999-9999-4999-8999-999999999902',
    'Choose the matching answer for each fraction question.', 70, 30,
    '{"questions":[{"id":"mg-q1","prompt":"Which fraction is equivalent to 1/2?","options":["2/4","1/3","3/4","2/5"],"correctIndex":0,"feedback":"2 out of 4 equal parts covers half of the whole!"},{"id":"mg-q2","prompt":"In the fraction 3/5, which number is the denominator?","options":["3","5","8","2"],"correctIndex":1,"feedback":"The bottom number (5) is the denominator."}]}'::jsonb,
    'published', v_admin_id, 1, now()
  ) on conflict (id) do nothing;

  insert into public.assessments (
    id, title, assessment_type, passing_score, max_attempts, xp_reward,
    show_explanations, boss_character_id, boss_name, boss_max_hp,
    student_max_hp, instructions, status, created_by, version, created_at
  ) values (
    '99999999-9999-4999-8999-999999999904',
    'Knowledge Golem Fraction Trial', 'formative', 70, 3, 60,
    true, v_boss_id, 'Knowledge Golem', 100, 100,
    'Answer each fraction challenge carefully to overcome the Knowledge Golem!',
    'published', v_admin_id, 1, now()
  ) on conflict (id) do nothing;

  insert into public.assessment_questions (
    id, assessment_id, prompt, question_type, options_json,
    correct_option_index, points, order_index, explanation
  ) values
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
    '99999999-9999-4999-8999-999999999904',
    'Which fraction equals half of a whole pizza?', 'multiple_choice',
    '["2/4","1/4","3/4","2/3"]'::jsonb, 0, 1, 1,
    '2/4 simplifies to 1/2 because 2 is half of 4.'
  ),
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02',
    '99999999-9999-4999-8999-999999999904',
    'True or False: In 4/7, the numerator is 4.', 'true_false',
    '["True","False"]'::jsonb, 0, 1, 2,
    'True. The top number in a fraction is the numerator.'
  ),
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03',
    '99999999-9999-4999-8999-999999999904',
    'If you share a chocolate bar equally among 4 friends, what fraction does 1 friend get?', 'multiple_choice',
    '["1/2","1/4","3/4","4/1"]'::jsonb, 1, 1, 3,
    'One piece out of 4 equal pieces is 1/4.'
  ) on conflict (id) do nothing;

  insert into public.quests (
    id, title, description, learning_module_id, game_map_id, created_by,
    xp_reward, status, npc_dialogue, instructions, required_lesson_ids,
    mini_game_id, assessment_id, npc_identifier, npc_name,
    npc_completion_dialogue, learning_objectives, version, created_at, updated_at
  ) values (
    '99999999-9999-4999-8999-999999999905',
    'Quest 1: The Fraction Bridge',
    'Study equal parts, practice in the mini-game, and challenge the Knowledge Golem.',
    '99999999-9999-4999-8999-999999999901', v_map_id, v_admin_id,
    100, 'published',
    'Welcome to Numberland Valley! Complete the lesson and warm-up before challenging the Knowledge Golem.',
    'Follow the quest checklist with your mentor.',
    array['99999999-9999-4999-8999-999999999902'::uuid],
    '99999999-9999-4999-8999-999999999903',
    '99999999-9999-4999-8999-999999999904',
    'guide_npc', 'Guide Maya',
    'Magnificent work! You mastered equal parts and earned your reward!',
    array['Master numerator and denominator meanings', 'Solve equivalent fraction questions'],
    1, now(), now()
  ) on conflict (id) do nothing;

  update public.assessments
  set quest_id = '99999999-9999-4999-8999-999999999905'
  where id = '99999999-9999-4999-8999-999999999904'
    and quest_id is null;
end;
$seed$;
