create extension if not exists pgcrypto;

create table public.provider_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.service_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

insert into public.service_categories (name) values
  ('Electrician'), ('Carpenter'), ('Plumber'), ('Painter'), ('Mechanic'),
  ('Welder'), ('Tailor'), ('Cleaner'), ('Air Conditioning Technician'),
  ('Mason / Bricklayer'), ('Tiler'), ('Roofer'), ('Gardener'), ('Other')
on conflict (name) do nothing;

create table public.provider_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  full_name text,
  phone_number text,
  email text,
  profile_photo_path text,
  professional_title text,
  primary_profession text,
  years_experience integer check (
    years_experience is null or years_experience between 0 and 80
  ),
  biography text,
  qualifications text,
  country text not null default 'Cameroon',
  region text,
  city text,
  neighborhood text,
  service_radius_km integer check (
    service_radius_km is null or service_radius_km between 1 and 500
  ),
  pricing_type text check (
    pricing_type is null or pricing_type in ('fixed', 'hourly', 'negotiable')
  ),
  starting_price numeric(12, 2) check (
    starting_price is null or starting_price >= 0
  ),
  currency text not null default 'XAF' check (currency ~ '^[A-Z]{3}$'),
  verification_status text not null default 'incomplete' check (
    verification_status in ('incomplete', 'pending', 'approved', 'rejected')
  ),
  rejection_reason text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.provider_categories (
  provider_id uuid not null references public.provider_profiles(id) on delete cascade,
  category_id uuid not null references public.service_categories(id),
  created_at timestamptz not null default now(),
  primary key (provider_id, category_id)
);

create table public.provider_portfolio (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.provider_profiles(id) on delete cascade,
  storage_path text not null unique,
  description text,
  created_at timestamptz not null default now(),
  constraint provider_portfolio_owned_path check (
    storage_path !~ '(^/|\\.\\.|\\\\)'
  )
);

create table public.provider_service_areas (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.provider_profiles(id) on delete cascade,
  country text not null default 'Cameroon',
  region text,
  city text,
  area_label text not null,
  created_at timestamptz not null default now(),
  unique (provider_id, area_label)
);

create table public.provider_verification_history (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.provider_profiles(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  previous_status text check (
    previous_status is null or previous_status in ('incomplete', 'pending', 'approved', 'rejected')
  ),
  new_status text not null check (
    new_status in ('incomplete', 'pending', 'approved', 'rejected')
  ),
  reason text,
  created_at timestamptz not null default now()
);

create index provider_profiles_discovery_idx
  on public.provider_profiles (verification_status, country, region, city);
create index provider_categories_category_idx
  on public.provider_categories (category_id);
create index provider_portfolio_provider_idx
  on public.provider_portfolio (provider_id);
create index provider_service_areas_provider_idx
  on public.provider_service_areas (provider_id);
create index provider_verification_history_provider_idx
  on public.provider_verification_history (provider_id, created_at desc);

create or replace function public.is_authorized_provider()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'account_type' = 'provider', false);
$$;

create or replace function public.is_provider_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.provider_admins
    where user_id = (select auth.uid())
  );
$$;

create or replace function public.update_provider_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.protect_provider_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  status_change_allowed boolean :=
    coalesce(current_setting('app.provider_status_change', true), '') = 'on';
begin
  if new.user_id <> old.user_id then
    raise exception 'Provider ownership cannot be changed';
  end if;

  if new.verification_status is distinct from old.verification_status
     and not status_change_allowed then
    raise exception 'Verification status can only be changed by an authorized workflow';
  end if;

  if old.verification_status = 'approved'
     and (
       new.full_name is distinct from old.full_name or
       new.phone_number is distinct from old.phone_number or
       new.email is distinct from old.email or
       new.profile_photo_path is distinct from old.profile_photo_path or
       new.professional_title is distinct from old.professional_title or
       new.primary_profession is distinct from old.primary_profession or
       new.years_experience is distinct from old.years_experience or
       new.biography is distinct from old.biography or
       new.qualifications is distinct from old.qualifications or
       new.country is distinct from old.country or
       new.region is distinct from old.region or
       new.city is distinct from old.city or
       new.neighborhood is distinct from old.neighborhood or
       new.service_radius_km is distinct from old.service_radius_km or
       new.pricing_type is distinct from old.pricing_type or
       new.starting_price is distinct from old.starting_price or
       new.currency is distinct from old.currency
     ) then
    new.verification_status := 'pending';
    new.rejection_reason := null;
    new.submitted_at := now();
    new.reviewed_at := null;
    perform set_config('app.provider_status_change', 'on', true);
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.record_provider_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.verification_status is distinct from old.verification_status then
    insert into public.provider_verification_history (
      provider_id, actor_id, previous_status, new_status, reason
    ) values (
      new.id, auth.uid(), old.verification_status, new.verification_status,
      new.rejection_reason
    );
  end if;
  return new;
end;
$$;

create trigger provider_profile_protect
before update on public.provider_profiles
for each row execute function public.protect_provider_profile();

create trigger provider_profile_status_history
after update on public.provider_profiles
for each row execute function public.record_provider_status_change();

create trigger provider_profile_updated_at
before update on public.provider_profiles
for each row execute function public.update_provider_updated_at();

create or replace function public.mark_provider_content_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_provider_id uuid;
  current_status text;
begin
  if tg_op = 'DELETE' then
    target_provider_id := old.provider_id;
  else
    target_provider_id := new.provider_id;
  end if;
  select verification_status into current_status
  from public.provider_profiles where id = target_provider_id;

  if current_status = 'approved' then
    perform set_config('app.provider_status_change', 'on', true);
    update public.provider_profiles
    set verification_status = 'pending',
        rejection_reason = null,
        submitted_at = now(),
        reviewed_at = null
    where id = target_provider_id;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger provider_categories_recheck
after insert or update or delete on public.provider_categories
for each row execute function public.mark_provider_content_change();

create trigger provider_portfolio_recheck
after insert or update or delete on public.provider_portfolio
for each row execute function public.mark_provider_content_change();

create trigger provider_areas_recheck
after insert or update or delete on public.provider_service_areas
for each row execute function public.mark_provider_content_change();

alter table public.provider_admins enable row level security;
alter table public.service_categories enable row level security;
alter table public.provider_profiles enable row level security;
alter table public.provider_categories enable row level security;
alter table public.provider_portfolio enable row level security;
alter table public.provider_service_areas enable row level security;
alter table public.provider_verification_history enable row level security;

revoke all on public.provider_admins from public, anon, authenticated;
revoke all on public.service_categories from public, anon, authenticated;
revoke all on public.provider_profiles from public, anon, authenticated;
revoke all on public.provider_categories from public, anon, authenticated;
revoke all on public.provider_portfolio from public, anon, authenticated;
revoke all on public.provider_service_areas from public, anon, authenticated;
revoke all on public.provider_verification_history from public, anon, authenticated;

grant select on public.service_categories to anon, authenticated;
grant select on public.provider_profiles to authenticated;
grant insert (
  user_id, full_name, phone_number, email, profile_photo_path,
  professional_title, primary_profession, years_experience, biography,
  qualifications, country, region, city, neighborhood, service_radius_km,
  pricing_type, starting_price, currency
) on public.provider_profiles to authenticated;
grant update (
  full_name, phone_number, email, profile_photo_path,
  professional_title, primary_profession, years_experience, biography,
  qualifications, country, region, city, neighborhood, service_radius_km,
  pricing_type, starting_price, currency
) on public.provider_profiles to authenticated;
grant select, insert, delete on public.provider_categories to authenticated;
grant select, insert, update, delete on public.provider_portfolio to authenticated;
grant select, insert, update, delete on public.provider_service_areas to authenticated;
grant select on public.provider_verification_history to authenticated;

create policy "Categories are readable"
on public.service_categories for select
to anon, authenticated using (true);

create policy "Providers read their own profile"
on public.provider_profiles for select
to authenticated using (
  user_id = (select auth.uid())
  and public.is_authorized_provider()
);

create policy "Provider admins read applications"
on public.provider_profiles for select
to authenticated using (public.is_provider_admin());

create policy "Providers create their own incomplete profile"
on public.provider_profiles for insert
to authenticated with check (
  user_id = (select auth.uid())
  and public.is_authorized_provider()
  and verification_status = 'incomplete'
);

create policy "Providers update their own profile"
on public.provider_profiles for update
to authenticated using (
  user_id = (select auth.uid())
  and public.is_authorized_provider()
) with check (
  user_id = (select auth.uid())
  and public.is_authorized_provider()
);

create policy "Providers manage their category selections"
on public.provider_categories for all
to authenticated using (
  exists (
    select 1 from public.provider_profiles p
    where p.id = provider_id and p.user_id = (select auth.uid())
  ) and public.is_authorized_provider()
) with check (
  exists (
    select 1 from public.provider_profiles p
    where p.id = provider_id and p.user_id = (select auth.uid())
  ) and public.is_authorized_provider()
);

create policy "Provider admins read selected categories"
on public.provider_categories for select
to authenticated using (public.is_provider_admin());

create policy "Providers manage their portfolio"
on public.provider_portfolio for all
to authenticated using (
  exists (
    select 1 from public.provider_profiles p
    where p.id = provider_id and p.user_id = (select auth.uid())
  ) and public.is_authorized_provider()
) with check (
  exists (
    select 1 from public.provider_profiles p
    where p.id = provider_id and p.user_id = (select auth.uid())
  ) and public.is_authorized_provider()
);

create policy "Provider admins read portfolio"
on public.provider_portfolio for select
to authenticated using (public.is_provider_admin());

create policy "Providers manage their service areas"
on public.provider_service_areas for all
to authenticated using (
  exists (
    select 1 from public.provider_profiles p
    where p.id = provider_id and p.user_id = (select auth.uid())
  ) and public.is_authorized_provider()
) with check (
  exists (
    select 1 from public.provider_profiles p
    where p.id = provider_id and p.user_id = (select auth.uid())
  ) and public.is_authorized_provider()
);

create policy "Provider admins read service areas"
on public.provider_service_areas for select
to authenticated using (public.is_provider_admin());

create policy "Providers read their verification history"
on public.provider_verification_history for select
to authenticated using (
  exists (
    select 1 from public.provider_profiles p
    where p.id = provider_id and p.user_id = (select auth.uid())
  ) and public.is_authorized_provider()
);

create policy "Provider admins read verification history"
on public.provider_verification_history for select
to authenticated using (public.is_provider_admin());

create or replace function public.ensure_provider_profile(
  p_full_name text,
  p_email text,
  p_phone_number text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_id uuid;
begin
  if auth.uid() is null or not public.is_authorized_provider() then
    raise exception 'An authorized provider account is required';
  end if;

  insert into public.provider_profiles (user_id, full_name, email, phone_number)
  values (auth.uid(), nullif(trim(p_full_name), ''), nullif(trim(p_email), ''),
          nullif(trim(p_phone_number), ''))
  on conflict (user_id) do update
    set full_name = coalesce(public.provider_profiles.full_name, excluded.full_name),
        email = excluded.email,
        phone_number = coalesce(public.provider_profiles.phone_number, excluded.phone_number)
  returning id into profile_id;

  return profile_id;
end;
$$;

create or replace function public.submit_provider_application(
  p_profile jsonb,
  p_categories text[],
  p_portfolio jsonb,
  p_service_areas text[]
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_id uuid;
  previous_status text;
  category_count integer;
  selected_category_count integer;
  item jsonb;
  cleaned_area text;
  new_status text;
begin
  if auth.uid() is null or not public.is_authorized_provider() then
    raise exception 'An authorized provider account is required';
  end if;

  select verification_status into previous_status
  from public.provider_profiles where user_id = auth.uid();

  if nullif(trim(p_profile ->> 'full_name'), '') is null
     or nullif(trim(p_profile ->> 'phone_number'), '') is null
     or nullif(trim(p_profile ->> 'email'), '') is null
     or nullif(trim(p_profile ->> 'professional_title'), '') is null
     or nullif(trim(p_profile ->> 'primary_profession'), '') is null
     or nullif(trim(p_profile ->> 'biography'), '') is null
     or nullif(trim(p_profile ->> 'region'), '') is null
     or nullif(trim(p_profile ->> 'city'), '') is null
     or nullif(trim(p_profile ->> 'neighborhood'), '') is null
     or nullif(p_profile ->> 'years_experience', '') is null
     or nullif(trim(p_profile ->> 'pricing_type'), '') is null then
    raise exception 'Complete all required application fields before submitting';
  end if;

  if (p_profile ->> 'years_experience') !~ '^[0-9]{1,2}$'
     or (p_profile ->> 'years_experience')::integer > 80 then
    raise exception 'Enter years of experience from 0 to 80';
  end if;

  if lower(trim(p_profile ->> 'email')) <> coalesce((
    select lower(email) from auth.users where id = auth.uid()
  ), '') then
    raise exception 'Use the email address associated with your account';
  end if;

  if trim(p_profile ->> 'phone_number') !~ '^\+?[0-9 ()-]+$'
     or length(regexp_replace(p_profile ->> 'phone_number', '[^0-9]', '', 'g'))
       not between 7 and 15 then
    raise exception 'Enter a valid phone number';
  end if;

  if coalesce(array_length(p_categories, 1), 0) = 0 then
    raise exception 'Select at least one service category';
  end if;

  if nullif(p_profile ->> 'service_radius_km', '') is null
     and not exists (
       select 1
       from unnest(coalesce(p_service_areas, array[]::text[])) as areas(label)
       where nullif(trim(areas.label), '') is not null
     ) then
    raise exception 'Enter a service radius or at least one additional service area';
  end if;

  if nullif(p_profile ->> 'service_radius_km', '') is not null
     and (
       (p_profile ->> 'service_radius_km') !~ '^[0-9]{1,3}$'
       or (p_profile ->> 'service_radius_km')::integer not between 1 and 500
     ) then
    raise exception 'Enter a service radius between 1 and 500 km';
  end if;

  select count(*) into category_count
  from public.service_categories where name = any(p_categories);
  select count(distinct selected.category_name) into selected_category_count
  from unnest(p_categories) as selected(category_name);
  if category_count <> selected_category_count then
    raise exception 'One or more selected service categories are invalid';
  end if;

  if p_profile ->> 'pricing_type' not in ('fixed', 'hourly', 'negotiable') then
    raise exception 'Select a valid pricing type';
  end if;

  if p_profile ->> 'pricing_type' <> 'negotiable'
     and (
       nullif(p_profile ->> 'starting_price', '') is null
       or (p_profile ->> 'starting_price')::numeric < 0
     ) then
    raise exception 'Enter a valid starting price';
  end if;

  if nullif(p_profile ->> 'profile_photo_path', '') is not null
     and split_part(p_profile ->> 'profile_photo_path', '/', 1) <> auth.uid()::text then
    raise exception 'Profile image must be uploaded to your own storage folder';
  end if;
  if nullif(p_profile ->> 'profile_photo_path', '') is not null
     and not exists (
       select 1 from storage.objects o
       where o.bucket_id = 'provider-portfolio'
         and o.name = p_profile ->> 'profile_photo_path'
     ) then
    raise exception 'Profile image could not be found in private storage';
  end if;

  perform set_config('app.provider_status_change', 'on', true);

  insert into public.provider_profiles (
    user_id, full_name, phone_number, email, profile_photo_path,
    professional_title, primary_profession, years_experience, biography,
    qualifications, country, region, city, neighborhood, service_radius_km,
    pricing_type, starting_price, currency, verification_status,
    rejection_reason, submitted_at, reviewed_at
  ) values (
    auth.uid(),
    trim(p_profile ->> 'full_name'),
    trim(p_profile ->> 'phone_number'),
    lower(trim(p_profile ->> 'email')),
    nullif(p_profile ->> 'profile_photo_path', ''),
    trim(p_profile ->> 'professional_title'),
    trim(p_profile ->> 'primary_profession'),
    nullif(p_profile ->> 'years_experience', '')::integer,
    trim(p_profile ->> 'biography'),
    nullif(trim(p_profile ->> 'qualifications'), ''),
    coalesce(nullif(trim(p_profile ->> 'country'), ''), 'Cameroon'),
    trim(p_profile ->> 'region'),
    trim(p_profile ->> 'city'),
    trim(p_profile ->> 'neighborhood'),
    nullif(p_profile ->> 'service_radius_km', '')::integer,
    p_profile ->> 'pricing_type',
    nullif(p_profile ->> 'starting_price', '')::numeric,
    coalesce(nullif(p_profile ->> 'currency', ''), 'XAF'),
    'pending', null, now(), null
  )
  on conflict (user_id) do update set
    full_name = excluded.full_name,
    phone_number = excluded.phone_number,
    email = excluded.email,
    profile_photo_path = excluded.profile_photo_path,
    professional_title = excluded.professional_title,
    primary_profession = excluded.primary_profession,
    years_experience = excluded.years_experience,
    biography = excluded.biography,
    qualifications = excluded.qualifications,
    country = excluded.country,
    region = excluded.region,
    city = excluded.city,
    neighborhood = excluded.neighborhood,
    service_radius_km = excluded.service_radius_km,
    pricing_type = excluded.pricing_type,
    starting_price = excluded.starting_price,
    currency = excluded.currency,
    verification_status = 'pending',
    rejection_reason = null,
    submitted_at = now(),
    reviewed_at = null,
    updated_at = now()
  returning id, verification_status into profile_id, new_status;

  if previous_status is null then
    insert into public.provider_verification_history (
      provider_id, actor_id, previous_status, new_status, reason
    ) values (
      profile_id, auth.uid(), 'incomplete', 'pending', null
    );
  end if;

  delete from public.provider_categories where provider_id = profile_id;
  insert into public.provider_categories (provider_id, category_id)
  select profile_id, c.id
  from public.service_categories c where c.name = any(p_categories);

  delete from public.provider_portfolio where provider_id = profile_id;
  for item in
    select entries.portfolio_item
    from jsonb_array_elements(coalesce(p_portfolio, '[]'::jsonb))
      as entries(portfolio_item)
  loop
    if split_part(item ->> 'storage_path', '/', 1) <> auth.uid()::text then
      raise exception 'Portfolio image must be uploaded to your own storage folder';
    end if;
    if not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'provider-portfolio'
        and o.name = item ->> 'storage_path'
    ) then
      raise exception 'A portfolio image could not be found in private storage';
    end if;
    insert into public.provider_portfolio (provider_id, storage_path, description)
    values (profile_id, item ->> 'storage_path', nullif(trim(item ->> 'description'), ''));
  end loop;

  delete from public.provider_service_areas where provider_id = profile_id;
  foreach cleaned_area in array coalesce(p_service_areas, array[]::text[])
  loop
    cleaned_area := trim(cleaned_area);
    if cleaned_area <> '' then
      insert into public.provider_service_areas (
        provider_id, country, region, city, area_label
      ) values (
        profile_id,
        coalesce(nullif(trim(p_profile ->> 'country'), ''), 'Cameroon'),
        trim(p_profile ->> 'region'),
        trim(p_profile ->> 'city'),
        cleaned_area
      ) on conflict (provider_id, area_label) do nothing;
    end if;
  end loop;

  return new_status;
end;
$$;

create or replace function public.save_provider_application_draft(
  p_profile jsonb,
  p_categories text[],
  p_portfolio jsonb,
  p_service_areas text[]
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_id uuid;
  category_count integer;
  selected_category_count integer;
  item jsonb;
  cleaned_area text;
  current_status text;
begin
  if auth.uid() is null or not public.is_authorized_provider() then
    raise exception 'An authorized provider account is required';
  end if;

  if nullif(p_profile ->> 'email', '') is not null
     and lower(trim(p_profile ->> 'email')) <> coalesce((
       select lower(email) from auth.users where id = auth.uid()
     ), '') then
    raise exception 'Use the email address associated with your account';
  end if;

  if nullif(trim(p_profile ->> 'phone_number'), '') is not null
     and (
       trim(p_profile ->> 'phone_number') !~ '^\+?[0-9 ()-]+$'
       or length(regexp_replace(p_profile ->> 'phone_number', '[^0-9]', '', 'g'))
         not between 7 and 15
     ) then
    raise exception 'Enter a valid phone number';
  end if;

  if coalesce(array_length(p_categories, 1), 0) > 0 then
    select count(*) into category_count
    from public.service_categories where name = any(p_categories);
    select count(distinct selected.category_name) into selected_category_count
    from unnest(p_categories) as selected(category_name);
    if category_count <> selected_category_count then
      raise exception 'One or more selected service categories are invalid';
    end if;
  end if;

  if nullif(p_profile ->> 'years_experience', '') is not null
     and (
       (p_profile ->> 'years_experience') !~ '^[0-9]{1,2}$'
       or (p_profile ->> 'years_experience')::integer > 80
     ) then
    raise exception 'Enter years of experience from 0 to 80';
  end if;

  if nullif(p_profile ->> 'service_radius_km', '') is not null
     and (
       (p_profile ->> 'service_radius_km') !~ '^[0-9]{1,3}$'
       or (p_profile ->> 'service_radius_km')::integer not between 1 and 500
     ) then
    raise exception 'Enter a service radius between 1 and 500 km';
  end if;

  if nullif(p_profile ->> 'pricing_type', '') is not null
     and p_profile ->> 'pricing_type' not in ('fixed', 'hourly', 'negotiable') then
    raise exception 'Select a valid pricing type';
  end if;

  if nullif(p_profile ->> 'starting_price', '') is not null
     and (p_profile ->> 'starting_price')::numeric < 0 then
    raise exception 'Starting price cannot be negative';
  end if;

  if nullif(p_profile ->> 'profile_photo_path', '') is not null
     and split_part(p_profile ->> 'profile_photo_path', '/', 1) <> auth.uid()::text then
    raise exception 'Profile image must be uploaded to your own storage folder';
  end if;
  if nullif(p_profile ->> 'profile_photo_path', '') is not null
     and not exists (
       select 1 from storage.objects o
       where o.bucket_id = 'provider-portfolio'
         and o.name = p_profile ->> 'profile_photo_path'
     ) then
    raise exception 'Profile image could not be found in private storage';
  end if;

  insert into public.provider_profiles (
    user_id, full_name, phone_number, email, profile_photo_path,
    professional_title, primary_profession, years_experience, biography,
    qualifications, country, region, city, neighborhood, service_radius_km,
    pricing_type, starting_price, currency
  ) values (
    auth.uid(),
    nullif(trim(p_profile ->> 'full_name'), ''),
    nullif(trim(p_profile ->> 'phone_number'), ''),
    lower(nullif(trim(p_profile ->> 'email'), '')),
    nullif(p_profile ->> 'profile_photo_path', ''),
    nullif(trim(p_profile ->> 'professional_title'), ''),
    nullif(trim(p_profile ->> 'primary_profession'), ''),
    nullif(p_profile ->> 'years_experience', '')::integer,
    nullif(trim(p_profile ->> 'biography'), ''),
    nullif(trim(p_profile ->> 'qualifications'), ''),
    coalesce(nullif(trim(p_profile ->> 'country'), ''), 'Cameroon'),
    nullif(trim(p_profile ->> 'region'), ''),
    nullif(trim(p_profile ->> 'city'), ''),
    nullif(trim(p_profile ->> 'neighborhood'), ''),
    nullif(p_profile ->> 'service_radius_km', '')::integer,
    nullif(p_profile ->> 'pricing_type', ''),
    nullif(p_profile ->> 'starting_price', '')::numeric,
    coalesce(nullif(trim(p_profile ->> 'currency'), ''), 'XAF')
  )
  on conflict (user_id) do update set
    full_name = excluded.full_name,
    phone_number = excluded.phone_number,
    email = excluded.email,
    profile_photo_path = excluded.profile_photo_path,
    professional_title = excluded.professional_title,
    primary_profession = excluded.primary_profession,
    years_experience = excluded.years_experience,
    biography = excluded.biography,
    qualifications = excluded.qualifications,
    country = excluded.country,
    region = excluded.region,
    city = excluded.city,
    neighborhood = excluded.neighborhood,
    service_radius_km = excluded.service_radius_km,
    pricing_type = excluded.pricing_type,
    starting_price = excluded.starting_price,
    currency = excluded.currency
  returning id, verification_status into profile_id, current_status;

  delete from public.provider_categories pc
  where pc.provider_id = profile_id
    and not exists (
      select 1
      from public.service_categories c
      where c.id = pc.category_id
        and c.name = any(coalesce(p_categories, array[]::text[]))
    );
  insert into public.provider_categories (provider_id, category_id)
  select profile_id, c.id
  from public.service_categories c
  where c.name = any(coalesce(p_categories, array[]::text[]))
    and not exists (
      select 1 from public.provider_categories pc
      where pc.provider_id = profile_id and pc.category_id = c.id
    );

  delete from public.provider_portfolio pp
  where pp.provider_id = profile_id
    and not exists (
      select 1
      from jsonb_array_elements(coalesce(p_portfolio, '[]'::jsonb))
        as entries(portfolio_item)
      where entries.portfolio_item ->> 'storage_path' = pp.storage_path
    );
  for item in
    select entries.portfolio_item
    from jsonb_array_elements(coalesce(p_portfolio, '[]'::jsonb))
      as entries(portfolio_item)
  loop
    if split_part(item ->> 'storage_path', '/', 1) <> auth.uid()::text
       or not exists (
         select 1 from storage.objects o
         where o.bucket_id = 'provider-portfolio'
           and o.name = item ->> 'storage_path'
       ) then
      raise exception 'Portfolio image is not available in your private storage';
    end if;
    update public.provider_portfolio
    set description = nullif(trim(item ->> 'description'), '')
    where provider_id = profile_id
      and storage_path = item ->> 'storage_path'
      and description is distinct from nullif(trim(item ->> 'description'), '');
    if not exists (
      select 1 from public.provider_portfolio
      where provider_id = profile_id
        and storage_path = item ->> 'storage_path'
    ) then
      insert into public.provider_portfolio (provider_id, storage_path, description)
      values (
        profile_id,
        item ->> 'storage_path',
        nullif(trim(item ->> 'description'), '')
      );
    end if;
  end loop;

  delete from public.provider_service_areas sa
  where sa.provider_id = profile_id
    and not (sa.area_label = any(coalesce(p_service_areas, array[]::text[])));
  foreach cleaned_area in array coalesce(p_service_areas, array[]::text[])
  loop
    cleaned_area := trim(cleaned_area);
    if cleaned_area <> '' then
      insert into public.provider_service_areas (
        provider_id, country, region, city, area_label
      ) values (
        profile_id,
        coalesce(nullif(trim(p_profile ->> 'country'), ''), 'Cameroon'),
        nullif(trim(p_profile ->> 'region'), ''),
        nullif(trim(p_profile ->> 'city'), ''),
        cleaned_area
      ) on conflict (provider_id, area_label) do nothing;
    end if;
  end loop;

  select verification_status into current_status
  from public.provider_profiles where id = profile_id;

  return current_status;
end;
$$;

create or replace function public.admin_review_provider(
  p_provider_id uuid,
  p_decision text,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_provider_admin() then
    raise exception 'Only an authorized provider administrator can review applications';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'Review decision must be approved or rejected';
  end if;

  if p_decision = 'rejected' and nullif(trim(p_reason), '') is null then
    raise exception 'A rejection reason is required';
  end if;

  perform set_config('app.provider_status_change', 'on', true);

  update public.provider_profiles
  set verification_status = p_decision,
      rejection_reason = case when p_decision = 'rejected' then trim(p_reason) else null end,
      reviewed_at = now()
  where id = p_provider_id and verification_status = 'pending';

  if not found then
    raise exception 'Provider application not found or is not pending review';
  end if;
end;
$$;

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

  update auth.users
  set raw_app_meta_data =
    coalesce(raw_app_meta_data, '{}'::jsonb) ||
    jsonb_build_object('account_type', 'provider'),
      updated_at = now()
  where id = p_user_id;

  if not found then
    raise exception 'User account not found';
  end if;
end;
$$;

create or replace view public.approved_provider_directory
with (security_barrier = true)
as
select
  p.id,
  p.professional_title,
  p.primary_profession,
  p.years_experience,
  p.biography,
  p.profile_photo_path,
  p.country,
  p.region,
  p.city,
  p.service_radius_km,
  p.pricing_type,
  p.starting_price,
  p.currency,
  p.created_at,
  coalesce(
    array_agg(distinct c.name) filter (where c.name is not null),
    array[]::text[]
  ) as categories
from public.provider_profiles p
left join public.provider_categories pc on pc.provider_id = p.id
left join public.service_categories c on c.id = pc.category_id
where p.verification_status = 'approved'
group by p.id;

revoke all on public.approved_provider_directory from public, authenticated, anon;
grant select on public.approved_provider_directory to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'provider-portfolio',
  'provider-portfolio',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

create policy "Providers upload their own portfolio images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'provider-portfolio'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.is_authorized_provider()
);

create policy "Providers read their own private portfolio images"
on storage.objects for select to authenticated
using (
  bucket_id = 'provider-portfolio'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.is_authorized_provider()
);

create policy "Provider admins read private portfolio images"
on storage.objects for select to authenticated
using (
  bucket_id = 'provider-portfolio'
  and public.is_provider_admin()
);

create policy "Providers update their own portfolio images"
on storage.objects for update to authenticated
using (
  bucket_id = 'provider-portfolio'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.is_authorized_provider()
)
with check (
  bucket_id = 'provider-portfolio'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.is_authorized_provider()
);

create policy "Providers delete their own portfolio images"
on storage.objects for delete to authenticated
using (
  bucket_id = 'provider-portfolio'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.is_authorized_provider()
);

grant execute on function public.ensure_provider_profile(text, text, text)
  to authenticated;
grant execute on function public.submit_provider_application(jsonb, text[], jsonb, text[])
  to authenticated;
grant execute on function public.save_provider_application_draft(jsonb, text[], jsonb, text[])
  to authenticated;
grant execute on function public.admin_review_provider(uuid, text, text)
  to authenticated;
grant execute on function public.admin_assign_provider_role(uuid)
  to authenticated;

revoke execute on function public.ensure_provider_profile(text, text, text)
  from public, anon;
revoke execute on function public.submit_provider_application(jsonb, text[], jsonb, text[])
  from public, anon;
revoke execute on function public.save_provider_application_draft(jsonb, text[], jsonb, text[])
  from public, anon;
revoke execute on function public.admin_review_provider(uuid, text, text) from public, anon;
revoke execute on function public.admin_assign_provider_role(uuid) from public, anon;
