create or replace function public.save_game_world_state(
  p_world_id uuid, p_player_x integer, p_player_y integer, p_active_quest_id uuid
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_role text;
begin
  select p.role::text into v_role
  from public.profiles p where p.id = v_user_id and p.is_active;

  if v_role is null or v_role not in ('student', 'teacher', 'admin') or not exists (
    select 1 from public.game_maps w
    where w.id = p_world_id and (
      v_role in ('teacher', 'admin')
      or (w.is_active and (
        w.subject_id is null or exists (
          select 1 from public.classroom_enrollments e
          join public.classrooms c on c.id = e.classroom_id
          where e.student_id = v_user_id and not c.is_archived and c.subject_id = w.subject_id
        )
      ))
    )
  ) then
    return false;
  end if;

  if p_player_x is null or p_player_x not between 0 and 10000
     or p_player_y is null or p_player_y not between 0 and 10000 then
    raise exception 'Invalid coordinates' using errcode = '22023';
  end if;

  if p_active_quest_id is not null and not exists (
    select 1 from public.quests q where q.id = p_active_quest_id and q.game_map_id = p_world_id
  ) then
    raise exception 'Invalid quest for this world' using errcode = '22023';
  end if;

  insert into public.student_world_states as existing
    (student_id, world_id, player_x, player_y, active_quest_id)
  values (v_user_id, p_world_id, p_player_x, p_player_y, p_active_quest_id)
  on conflict (student_id, world_id) do update
    set player_x = excluded.player_x, player_y = excluded.player_y,
        active_quest_id = excluded.active_quest_id, updated_at = now()
  where (existing.player_x, existing.player_y, existing.active_quest_id)
    is distinct from (excluded.player_x, excluded.player_y, excluded.active_quest_id);

  return true;
end;
$$;

revoke all on function public.save_game_world_state(uuid, integer, integer, uuid) from public, anon;
grant execute on function public.save_game_world_state(uuid, integer, integer, uuid) to authenticated;
