-- Auth Hardening & Account Invitations Migration

-- 1. Prevent non-admins from escalating their own role or reactivating disabled accounts
create or replace function public.prevent_self_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Allow service-role / postgres migrations (where auth.uid() is null)
  if auth.uid() is null then
    return new;
  end if;

  if public.current_user_role() <> 'admin' then
    if new.role is distinct from old.role then
      raise exception 'Forbidden: only administrators can change account roles.';
    end if;
    if new.is_active is distinct from old.is_active then
      raise exception 'Forbidden: only administrators can change account activation status.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prevent_self_privilege_escalation on public.profiles;
create trigger trg_prevent_self_privilege_escalation
  before update on public.profiles
  for each row execute function public.prevent_self_privilege_escalation();

-- 2. Track authorized account invitations (Admin-only)
create table if not exists public.account_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  full_name text not null,
  role public.user_role not null,
  invited_by uuid not null references public.profiles (id) on delete restrict,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_account_invitations_email on public.account_invitations (email);

alter table public.account_invitations enable row level security;

create policy "invitations_admin_only"
on public.account_invitations for all
to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');
