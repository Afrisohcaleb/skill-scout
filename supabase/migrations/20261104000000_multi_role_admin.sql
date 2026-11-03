create table public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('customer', 'provider')),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

alter table public.user_roles enable row level security;
revoke all on public.user_roles from public, anon, authenticated;
grant select on public.user_roles to authenticated;

insert into public.user_roles (user_id, role)
select id, 'customer' from auth.users
on conflict do nothing;

insert into public.user_roles (user_id, role)
select id, 'provider'
from auth.users
where raw_user_meta_data ->> 'account_type' = 'provider'
   or raw_app_meta_data ->> 'account_type' = 'provider'
on conflict do nothing;

create policy "Users read their own roles"
on public.user_roles for select
to authenticated
using (user_id = (select auth.uid()));

create policy "Provider admins read account roles"
on public.user_roles for select
to authenticated
using (public.is_provider_admin());

create or replace function public.initialize_user_roles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_roles (user_id, role)
  values (new.id, 'customer')
  on conflict do nothing;

  if new.raw_user_meta_data ->> 'account_type' = 'provider' then
    insert into public.user_roles (user_id, role)
    values (new.id, 'provider')
    on conflict do nothing;
  end if;

  return new;
end;
$$;

create trigger initialize_user_roles_after_signup
after insert on auth.users
for each row execute function public.initialize_user_roles();

create or replace function public.get_current_account_roles()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(role order by role), array[]::text[])
  from (
    select ur.role
    from public.user_roles ur
    where ur.user_id = (select auth.uid())
    union
    select 'admin'::text
    where public.is_provider_admin()
  ) roles;
$$;

revoke all on function public.get_current_account_roles() from public, anon;
grant execute on function public.get_current_account_roles() to authenticated;

create or replace function public.request_provider_access()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in before requesting provider access';
  end if;

  insert into public.user_roles (user_id, role)
  values (auth.uid(), 'provider')
  on conflict do nothing;
end;
$$;

revoke all on function public.request_provider_access() from public, anon;
grant execute on function public.request_provider_access() to authenticated;

create or replace function public.is_authorized_provider()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = (select auth.uid())
      and role = 'provider'
  );
$$;

revoke all on function public.is_provider_admin() from public, anon;
grant execute on function public.is_provider_admin() to authenticated;

revoke all on function public.is_authorized_provider() from public, anon;
grant execute on function public.is_authorized_provider() to authenticated;

create or replace function public.admin_assign_provider_role(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_provider_admin() then
    raise exception 'Only an authorized provider administrator can grant provider access';
  end if;

  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'User account not found';
  end if;

  insert into public.user_roles (user_id, role)
  select id, 'provider' from auth.users where id = p_user_id
  on conflict do nothing;
end;
$$;

revoke all on function public.admin_assign_provider_role(uuid)
  from public, anon;
grant execute on function public.admin_assign_provider_role(uuid)
  to authenticated;

create or replace function public.admin_dashboard_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.is_provider_admin() then
    raise exception 'Administrator access is required';
  end if;

  select jsonb_build_object(
    'total_users', (
      select count(*) from public.user_roles where role = 'customer'
    ),
    'total_customers', (
      select count(*) from public.user_roles where role = 'customer'
    ),
    'total_providers', (
      select count(*) from public.user_roles where role = 'provider'
    ),
    'pending_providers', (
      select count(*) from public.provider_profiles
      where verification_status = 'pending'
    ),
    'approved_providers', (
      select count(*) from public.provider_profiles
      where verification_status = 'approved'
    ),
    'rejected_providers', (
      select count(*) from public.provider_profiles
      where verification_status = 'rejected'
    )
  ) into result;

  return result;
end;
$$;

revoke all on function public.admin_dashboard_overview()
  from public, anon;
grant execute on function public.admin_dashboard_overview()
  to authenticated;

comment on table public.user_roles is
  'Account capabilities. Admin membership remains exclusively in provider_admins.';
