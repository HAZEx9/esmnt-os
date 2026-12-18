# Putting ESMNT OS on Supabase

Nothing here has been run against a real project yet. Do it in this order once the ESMNT OS
Supabase project exists (region eu-central-1, name `esmnt-os`).

## 1. Database

```sh
supabase link --project-ref <esmnt-os ref>
supabase db push --remote   # every file in supabase/migrations, in order (newer CLIs need --remote)
```

The database starts with ESMNT's roles, settings and sales pipelines, and no people. Turn on
the `pg_cron` extension (Database > Extensions) before the push to get the nightly clean-up job.

## 2. The first owner

Open `supabase/esmnt/first_owner.sql`, put in your name and email, and run it in the SQL editor
(or `psql -f`). Then make your login: Authentication > Users > Add user, same email, "Auto
confirm". Sign in at os.esmnt.com: you'll set a new password if asked, then scan a code with an
authenticator app. Everyone after you is added from Users & logins inside ESMNT OS.

## 3. Functions

```sh
supabase functions deploy staff-admin
supabase functions deploy product-admin
supabase functions deploy intake --no-verify-jwt
```

Secrets, set by you (never committed, never pasted in chat):

```sh
supabase secrets set MOKHTAR_SUPABASE_URL=https://wczsrbqxyegnblfhgqet.supabase.co
supabase secrets set MOKHTAR_SERVICE_ROLE_KEY=...        # Mokhtar's service role key
supabase secrets set INTAKE_ORIGINS=https://esmnt.com,https://www.esmnt.com
# optional: INTAKE_SALT, INTAKE_REF_PREFIX, RECAPTCHA_SECRET, RECAPTCHA_MIN_SCORE
```

## 4. The app

In `app/.env` (or the host's build settings) set `VITE_SUPABASE_URL` and
`VITE_SUPABASE_ANON_KEY` from Project settings > API, then `npm run build` in `app/` and serve
`app/dist` at os.esmnt.com (any static host; send unknown paths to `index.html`).

## What changed from the Google Cloud version

| Was (gcp/api) | Now |
| --- | --- |
| Identity Platform sign-in, TOTP checked at the gateway | Supabase Auth with MFA. The database refuses a password-only (aal1) session everywhere except its own profile |
| Cloud Storage signed links | Supabase Storage buckets (recordings, applicant-files, hr-files, announcements) |
| Polling for live updates | Supabase Realtime |
| `/functions/v1/staff-admin` in the gateway | `supabase/functions/staff-admin`, same rules |
| `/intake/v1/careers`, `/intake/v1/contact` | `/functions/v1/intake/careers`, `/functions/v1/intake/contact` |
| Cloud Run job for retention | pg_cron job `esmnt-retention`, 03:30 UTC |

Two-step can be switched off for everyone in an emergency with
`update settings set require_two_step = false` (owners only).
