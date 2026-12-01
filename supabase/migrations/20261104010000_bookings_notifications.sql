create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default (
    'SS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
  ),
  customer_user_id uuid not null references auth.users(id) on delete restrict,
  provider_profile_id uuid not null references public.provider_profiles(id) on delete restrict,
  customer_name text not null,
  customer_email text not null,
  customer_phone text,
  provider_name text not null,
  provider_title text,
  provider_user_id uuid not null references auth.users(id) on delete restrict,
  service_required text not null check (length(trim(service_required)) between 2 and 120),
  job_description text not null check (length(trim(job_description)) between 10 and 4000),
  customer_location text not null check (length(trim(customer_location)) between 3 and 500),
  preferred_date date not null,
  preferred_time time not null,
  additional_notes text check (additional_notes is null or length(additional_notes) <= 2000),
  status text not null default 'pending' check (
    status in ('pending', 'accepted', 'rejected', 'in_progress', 'completed', 'cancelled')
  ),
  rejection_reason text,
  accepted_at timestamptz,
  rejected_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint booking_not_self_owned check (customer_user_id <> provider_user_id)
);

create index bookings_customer_idx
  on public.bookings (customer_user_id, created_at desc);
create index bookings_provider_idx
  on public.bookings (provider_profile_id, status, preferred_date);

create table public.booking_attachments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  storage_path text not null unique,
  created_at timestamptz not null default now(),
  constraint booking_attachment_owned_path check (
    storage_path !~ '(^/|\\.\\.|\\\\)'
  )
);

create index booking_attachments_booking_idx
  on public.booking_attachments (booking_id);

create table public.booking_status_history (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  previous_status text check (
    previous_status is null or previous_status in (
      'pending', 'accepted', 'rejected', 'in_progress', 'completed', 'cancelled'
    )
  ),
  new_status text not null check (
    new_status in ('pending', 'accepted', 'rejected', 'in_progress', 'completed', 'cancelled')
  ),
  changed_by uuid references auth.users(id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);

create index booking_status_history_booking_idx
  on public.booking_status_history (booking_id, created_at);

create table public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  booking_id uuid references public.bookings(id) on delete cascade,
  notification_type text not null check (notification_type in (
    'booking_requested', 'booking_accepted', 'booking_rejected',
    'booking_cancelled', 'booking_in_progress', 'booking_completed'
  )),
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index user_notifications_unread_idx
  on public.user_notifications (user_id, created_at desc)
  where read_at is null;

alter table public.bookings enable row level security;
alter table public.booking_attachments enable row level security;
alter table public.booking_status_history enable row level security;
alter table public.user_notifications enable row level security;

revoke all on public.bookings from public, anon, authenticated;
revoke all on public.booking_attachments from public, anon, authenticated;
revoke all on public.booking_status_history from public, anon, authenticated;
revoke all on public.user_notifications from public, anon, authenticated;
grant select on public.bookings to authenticated;
grant select on public.booking_attachments to authenticated;
grant select on public.booking_status_history to authenticated;
grant select on public.user_notifications to authenticated;
grant update (read_at) on public.user_notifications to authenticated;

create policy "Booking participants and admins read bookings"
on public.bookings for select to authenticated
using (
  customer_user_id = (select auth.uid())
  or provider_user_id = (select auth.uid())
  or public.is_provider_admin()
);

create policy "Booking participants and admins read attachments"
on public.booking_attachments for select to authenticated
using (
  exists (
    select 1 from public.bookings b
    where b.id = booking_id
      and (
        b.customer_user_id = (select auth.uid())
        or b.provider_user_id = (select auth.uid())
        or public.is_provider_admin()
      )
  )
);

create policy "Booking participants and admins read status history"
on public.booking_status_history for select to authenticated
using (
  exists (
    select 1 from public.bookings b
    where b.id = booking_id
      and (
        b.customer_user_id = (select auth.uid())
        or b.provider_user_id = (select auth.uid())
        or public.is_provider_admin()
      )
  )
);

create policy "Users read their own notifications"
on public.user_notifications for select to authenticated
using (user_id = (select auth.uid()));

create policy "Users mark their own notifications read"
on public.user_notifications for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create or replace function public.record_booking_status_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.booking_status_history (
      booking_id, previous_status, new_status, changed_by
    ) values (new.id, null, new.status, auth.uid());
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into public.booking_status_history (
      booking_id, previous_status, new_status, changed_by, reason
    ) values (
      new.id, old.status, new.status, auth.uid(), new.rejection_reason
    );
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create trigger bookings_status_history
before insert or update on public.bookings
for each row execute function public.record_booking_status_history();

create or replace function public.notify_booking_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  recipient_id uuid;
  notice_type text;
  notice_message text;
begin
  if tg_op = 'INSERT' then
    recipient_id := new.provider_user_id;
    notice_type := 'booking_requested';
    notice_message := 'A customer requested ' || new.service_required || '.';
  else
    if new.status is not distinct from old.status then
      return new;
    end if;
    recipient_id := case
      when auth.uid() = new.provider_user_id then new.customer_user_id
      else new.provider_user_id
    end;
    notice_type := case new.status
      when 'accepted' then 'booking_accepted'
      when 'rejected' then 'booking_rejected'
      when 'cancelled' then 'booking_cancelled'
      when 'in_progress' then 'booking_in_progress'
      when 'completed' then 'booking_completed'
      else null
    end;
    notice_message := case new.status
      when 'accepted' then 'Your booking request was accepted.'
      when 'rejected' then 'Your booking request was rejected.'
      when 'cancelled' then 'A booking was cancelled.'
      when 'in_progress' then 'The provider started the job.'
      when 'completed' then 'The provider marked the job complete.'
      else null
    end;
  end if;

  if recipient_id is not null and notice_type is not null then
    insert into public.user_notifications (
      user_id, booking_id, notification_type, message
    ) values (
      recipient_id, new.id, notice_type, notice_message
    );
  end if;
  return new;
end;
$$;

create trigger bookings_notify_participants
after insert or update of status on public.bookings
for each row execute function public.notify_booking_status();

create or replace function public.can_access_booking_attachment(object_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.booking_attachments a
    join public.bookings b on b.id = a.booking_id
    where a.storage_path = object_path
      and (
        b.customer_user_id = (select auth.uid())
        or b.provider_user_id = (select auth.uid())
        or public.is_provider_admin()
      )
  );
$$;

revoke all on function public.can_access_booking_attachment(text)
  from public, anon, authenticated;
grant execute on function public.can_access_booking_attachment(text)
  to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'booking-attachments',
  'booking-attachments',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

create policy "Customers upload booking attachments"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'booking-attachments'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = 'customer'
  )
);

create policy "Booking participants read attachments"
on storage.objects for select to authenticated
using (
  bucket_id = 'booking-attachments'
  and public.can_access_booking_attachment(name)
);

create policy "Customers delete unattached booking images"
on storage.objects for delete to authenticated
using (
  bucket_id = 'booking-attachments'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and not exists (
    select 1 from public.booking_attachments
    where storage_path = name
  )
);

create or replace function public.create_booking(
  p_provider_profile_id uuid,
  p_service_required text,
  p_job_description text,
  p_customer_location text,
  p_preferred_date date,
  p_preferred_time time,
  p_additional_notes text default null,
  p_attachment_paths text[] default array[]::text[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  provider record;
  customer record;
  new_booking_id uuid;
  attachment_path text;
begin
  if current_user_id is null or not exists (
    select 1 from public.user_roles
    where user_id = current_user_id and role = 'customer'
  ) then
    raise exception 'Customer access is required to create a booking';
  end if;

  if nullif(trim(p_service_required), '') is null
     or length(trim(p_service_required)) > 120 then
    raise exception 'Enter the service you need';
  end if;
  if nullif(trim(p_job_description), '') is null
     or length(trim(p_job_description)) < 10
     or length(trim(p_job_description)) > 4000 then
    raise exception 'Describe the job in 10 to 4000 characters';
  end if;
  if nullif(trim(p_customer_location), '') is null
     or length(trim(p_customer_location)) > 500 then
    raise exception 'Enter the service location';
  end if;
  if (p_preferred_date + p_preferred_time)
     <= (now() at time zone 'Africa/Douala') then
    raise exception 'Choose a future date and time';
  end if;
  if length(coalesce(p_additional_notes, '')) > 2000 then
    raise exception 'Additional notes must be 2000 characters or fewer';
  end if;
  if coalesce(array_length(p_attachment_paths, 1), 0) > 5 then
    raise exception 'A booking can include at most five job images';
  end if;

  select p.id, p.user_id, p.full_name, p.professional_title
    into provider
  from public.provider_profiles p
  where p.id = p_provider_profile_id
    and p.verification_status = 'approved';
  if not found then
    raise exception 'This provider is not available for booking';
  end if;
  if provider.user_id = current_user_id then
    raise exception 'You cannot book your own provider profile';
  end if;

  select u.email,
         coalesce(
           nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
           nullif(trim(u.raw_user_meta_data ->> 'name'), ''),
           u.email
         ) as full_name,
         nullif(trim(u.raw_user_meta_data ->> 'phone_number'), '') as phone_number
    into customer
  from auth.users u
  where u.id = current_user_id;

  insert into public.bookings (
    customer_user_id, provider_profile_id, provider_user_id,
    customer_name, customer_email, customer_phone, provider_name,
    provider_title, service_required, job_description, customer_location,
    preferred_date, preferred_time, additional_notes
  ) values (
    current_user_id, provider.id, provider.user_id,
    customer.full_name, customer.email, customer.phone_number,
    coalesce(provider.full_name, provider.professional_title, 'Service provider'),
    provider.professional_title, trim(p_service_required),
    trim(p_job_description), trim(p_customer_location),
    p_preferred_date, p_preferred_time, nullif(trim(p_additional_notes), '')
  ) returning id into new_booking_id;

  foreach attachment_path in array coalesce(p_attachment_paths, array[]::text[])
  loop
    if split_part(attachment_path, '/', 1) <> current_user_id::text
       or not exists (
         select 1 from storage.objects
         where bucket_id = 'booking-attachments'
           and name = attachment_path
       ) then
      raise exception 'A booking image is missing or is not owned by this account';
    end if;
    insert into public.booking_attachments (booking_id, storage_path)
    values (new_booking_id, attachment_path);
  end loop;

  return new_booking_id;
end;
$$;

revoke all on function public.create_booking(
  uuid, text, text, text, date, time, text, text[]
) from public, anon;
grant execute on function public.create_booking(
  uuid, text, text, text, date, time, text, text[]
) to authenticated;

create or replace function public.transition_booking(
  p_booking_id uuid,
  p_action text,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  booking_record public.bookings%rowtype;
  next_status text;
begin
  if auth.uid() is null then
    raise exception 'Sign in to update a booking';
  end if;

  select * into booking_record
  from public.bookings
  where id = p_booking_id
  for update;
  if not found then
    raise exception 'Booking not found';
  end if;

  if p_action = 'accept' and booking_record.provider_user_id = auth.uid()
     and booking_record.status = 'pending' then
    next_status := 'accepted';
  elsif p_action = 'reject' and booking_record.provider_user_id = auth.uid()
     and booking_record.status = 'pending' then
    next_status := 'rejected';
  elsif p_action = 'start' and booking_record.provider_user_id = auth.uid()
     and booking_record.status = 'accepted' then
    next_status := 'in_progress';
  elsif p_action = 'complete' and booking_record.provider_user_id = auth.uid()
     and booking_record.status = 'in_progress' then
    next_status := 'completed';
  elsif p_action = 'cancel' and booking_record.customer_user_id = auth.uid()
     and booking_record.status in ('pending', 'accepted') then
    next_status := 'cancelled';
  else
    raise exception 'This booking action is not allowed for its current status';
  end if;

  update public.bookings
  set status = next_status,
      rejection_reason = case
        when next_status = 'rejected' then nullif(trim(p_reason), '')
        else null
      end,
      accepted_at = case when next_status = 'accepted' then now() else accepted_at end,
      rejected_at = case when next_status = 'rejected' then now() else rejected_at end,
      started_at = case when next_status = 'in_progress' then now() else started_at end,
      completed_at = case when next_status = 'completed' then now() else completed_at end,
      cancelled_at = case when next_status = 'cancelled' then now() else cancelled_at end,
      updated_at = now()
  where id = booking_record.id;
end;
$$;

revoke all on function public.transition_booking(uuid, text, text)
  from public, anon;
grant execute on function public.transition_booking(uuid, text, text)
  to authenticated;

create or replace function public.admin_booking_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_provider_admin() then
    raise exception 'Administrator access is required';
  end if;
  return jsonb_build_object(
    'total_bookings', (select count(*) from public.bookings),
    'pending_bookings', (select count(*) from public.bookings where status = 'pending'),
    'active_bookings', (select count(*) from public.bookings where status in ('accepted', 'in_progress')),
    'completed_bookings', (select count(*) from public.bookings where status = 'completed')
  );
end;
$$;

revoke all on function public.admin_booking_overview() from public, anon;
grant execute on function public.admin_booking_overview() to authenticated;
