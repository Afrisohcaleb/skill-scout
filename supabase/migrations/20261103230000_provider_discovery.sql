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
  p.full_name,
  coalesce(
    (
      select array_agg(
        distinct concat_ws(', ', sa.area_label, sa.city, sa.region)
        order by concat_ws(', ', sa.area_label, sa.city, sa.region)
      )
      from public.provider_service_areas sa
      where sa.provider_id = p.id
    ),
    array[]::text[]
  ) as service_areas
from public.provider_profiles p
left join public.provider_categories pc on pc.provider_id = p.id
left join public.service_categories c on c.id = pc.category_id
where p.verification_status = 'approved'
group by p.id;

create or replace view public.approved_provider_profile_details
with (security_barrier = true)
as
select
  p.id,
  p.full_name,
  p.professional_title,
  p.primary_profession,
  p.years_experience,
  p.biography,
  p.qualifications,
  p.profile_photo_path,
  p.country,
  p.region,
  p.city,
  p.service_radius_km,
  p.pricing_type,
  p.starting_price,
  p.currency,
  coalesce(
    (
      select array_agg(c.name order by c.name)
      from public.provider_categories pc
      join public.service_categories c on c.id = pc.category_id
      where pc.provider_id = p.id
    ),
    array[]::text[]
  ) as categories,
  coalesce(
    (
      select array_agg(
        distinct concat_ws(', ', sa.area_label, sa.city, sa.region)
        order by concat_ws(', ', sa.area_label, sa.city, sa.region)
      )
      from public.provider_service_areas sa
      where sa.provider_id = p.id
    ),
    array[]::text[]
  ) as service_areas,
  coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'country', sa.country,
          'region', sa.region,
          'city', sa.city,
          'area_label', sa.area_label
        )
        order by sa.created_at
      )
      from public.provider_service_areas sa
      where sa.provider_id = p.id
    ),
    '[]'::jsonb
  ) as service_area_details,
  coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'id', pp.id,
          'storage_path', pp.storage_path,
          'description', pp.description
        )
        order by pp.created_at
      )
      from public.provider_portfolio pp
      where pp.provider_id = p.id
    ),
    '[]'::jsonb
  ) as portfolio
from public.provider_profiles p
where p.verification_status = 'approved';

revoke all on public.approved_provider_profile_details from public, anon;
grant select on public.approved_provider_profile_details to authenticated;

create or replace function public.is_approved_provider_portfolio_image(
  object_path text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.provider_portfolio pp
    join public.provider_profiles p on p.id = pp.provider_id
    where pp.storage_path = object_path
      and p.verification_status = 'approved'
  );
$$;

revoke all on function public.is_approved_provider_portfolio_image(text)
  from public, anon, authenticated;
grant execute on function public.is_approved_provider_portfolio_image(text)
  to authenticated;

create policy "Customers can view approved provider portfolio images"
on storage.objects for select to authenticated
using (
  bucket_id = 'provider-portfolio'
  and public.is_approved_provider_portfolio_image(name)
);
