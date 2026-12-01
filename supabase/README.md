# Provider onboarding setup

Apply `migrations/20261103010000_provider_onboarding.sql` to the Supabase project
before opening provider onboarding. The migration creates the provider profile,
service category, selected category, service area, portfolio, admin, and
verification history tables; enables RLS; creates the private storage bucket;
and defines the verification RPCs.

Then apply `migrations/20261103210000_customer_discovery.sql`. This adds the
active-category flag, adds provider names to the approved-only public directory
view, and allows read access to profile-photo objects only while the matching
provider is approved. The portfolio bucket remains private; portfolio images
and verification details are not exposed to customers.

Apply `migrations/20261103230000_provider_discovery.sql` after those migrations.
It adds service areas to the approved-only directory, creates a customer-safe
approved provider detail view, and grants authenticated users read access to
portfolio image objects only when the image belongs to an approved provider.
It does not add ratings or reviews because no customer review schema currently
exists.

Apply `migrations/20261104000000_multi_role_admin.sql` last. It creates a
multi-role `user_roles` table, backfills existing users, and creates the signup
role trigger and admin overview RPC. Every account receives customer
capabilities; provider accounts can hold both roles. Existing provider account
metadata is used only to preserve provider capability during migration; future
authorization uses `user_roles`, not editable metadata. A customer can request
provider capability from their profile without creating another Auth account.

Apply `migrations/20261104010000_bookings_notifications.sql` after the
multi-role migration. It creates booking records, status history, private job
image attachments, and in-app notifications. It also creates the private
`booking-attachments` Storage bucket with a 10 MB per-image limit and
JPEG/PNG/WebP restrictions.

Bookings can only be created through `create_booking`, which verifies customer
capability and that the provider profile is approved. Status transitions use
`transition_booking`, which checks the participant and current status in SQL.
The RLS policies allow customers and the assigned provider to read a booking;
only the customer can cancel a pending or accepted booking, and only the
assigned provider can accept, reject, start, or complete it. Status history and
notifications are database-backed. Booking times are interpreted as local
Cameroon time (`Africa/Douala`) for future-time validation.

No separate booking Edge Function or extra environment variable is required.
Apply the booking migration in Supabase SQL Editor (or through the Supabase CLI)
before using booking routes. Push notifications are not configured; use the
in-app Notifications screen for booking updates.

## Create the first administrator

Register the intended administrator through the ordinary app first, then use
the Supabase SQL editor or another trusted database admin connection to assign
the existing Auth user's UUID:

```sql
insert into public.provider_admins (user_id)
values ('<admin-auth-user-uuid>');
```

This controlled database operation is the only bootstrap step. Do not expose
the service-role key or add admin assignment to the client. Admins are detected
through `provider_admins`, not user metadata or ordinary mode switching.

## Deploy admin account management

Deploy `functions/admin-user-management/index.ts` as the
`admin-user-management` Supabase Edge Function. It verifies the caller's Auth
JWT and `provider_admins` membership before listing users or suspending and
reactivating accounts. The function uses Supabase's server-side
`SUPABASE_SERVICE_ROLE_KEY`; the key must remain an Edge Function secret and
must never be added to Expo environment variables or mobile code.

The existing `admin_review_provider` RPC remains the only provider approval
and rejection operation. It verifies administrator membership in SQL and
records every status change in `provider_verification_history`. Rejection
requires a reason. Only approved profiles appear in customer discovery.

The `provider_admins` table is a protected administrator allowlist; `user_roles`
has no client write policy. Providers can request only their own provider
capability using `request_provider_access`. The role enables an application,
not approval or public visibility.

To grant provider capability to an existing account as an administrator:

```sql
select public.admin_assign_provider_role('<provider-auth-user-uuid>');
```

Deploy the function with the Supabase CLI after linking the project:

```text
supabase functions deploy admin-user-management
```

The function uses the platform-provided `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
and `SUPABASE_SERVICE_ROLE_KEY` Edge Function secrets. Do not copy these values
into the app's `.env` file.

## Storage

The migration creates the private `provider-portfolio` bucket with a 10 MB
maximum per image and JPEG, PNG, and WebP content types. RLS restricts uploads,
reads, updates, and deletes to the provider's own `<auth-user-uuid>/...` folder.
The app uses signed URLs for temporary previews; the bucket is not public.
