alter table public.service_categories
  add column if not exists is_active boolean not null default true;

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
  ) as categories,
  p.full_name
from public.provider_profiles p
left join public.provider_categories pc on pc.provider_id = p.id
left join public.service_categories c on c.id = pc.category_id
where p.verification_status = 'approved'
group by p.id;

create or replace function public.is_approved_provider_avatar(object_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.provider_profiles p
    where p.verification_status = 'approved'
      and p.profile_photo_path = object_path
  );
$$;

revoke all on function public.is_approved_provider_avatar(text)
  from public, anon, authenticated;
grant execute on function public.is_approved_provider_avatar(text)
  to anon, authenticated;

create policy "Customers can view approved provider profile photos"
on storage.objects for select to anon, authenticated
using (
  bucket_id = 'provider-portfolio'
  and public.is_approved_provider_avatar(name)
);
