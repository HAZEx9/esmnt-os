# Quasar on Google Cloud

Everything Quasar needs runs in the Tida project `software-flair`, region `us-central1`.
Supabase is no longer used.

| Piece | Where | What it does |
|---|---|---|
| Web app | Cloud Run `quasar` | the built app (`deploy/cloudrun/`) |
| API | Cloud Run `quasar-api` | `gcp/api/`: a gateway plus PostgREST beside it |
| Database | Cloud SQL `quasar-db-us`, database `quasar` | Postgres 16, `db-g1-small`, daily backups and point-in-time recovery |
| Logins | Identity Platform | email + password, invite-only (nobody can sign themselves up) |
| Files | Cloud Storage `software-flair-quasar-files-us` | one folder per old bucket: `recordings/`, `applicant-files/`, `hr-files/` |
| Secrets | Secret Manager | `quasar-db-password`, `quasar-authenticator-password`, `quasar-jwt-secret`, `quasar-pgrst-db-uri` |

## How a request is checked

1. The app signs in with Identity Platform (`app/src/lib/gcp.ts`) and gets a Google ID token.
2. Every call goes to `quasar-api` with that token. The gateway verifies it with Google
   (a disabled, i.e. suspended, login is refused) and swaps it for a five-minute token
   PostgREST trusts: `{ sub: <uid>, role: 'authenticated' }`.
3. PostgREST runs the query as `authenticated`, and the same row-level security rules as on
   Supabase decide what that person may see. `auth.uid()` reads `sub` (see `db/00_compat.sql`).

Login ids are uuids we choose, so `profiles.user_id` and every rule keep working. A login is
also a row in `auth.users`; making one there links it to a person through `pending_links`.

The app keeps the supabase-js client for its query builder only; `lib/supabase.ts` swaps its
sign-in, files and live updates for the Google Cloud versions under the same names. Live
tables refresh every 10 seconds while the tab is visible instead of instantly.

## The API (`gcp/api/server.mjs`)

- `/rest/v1/*`: PostgREST, as the signed-in person (or `anon` with no token).
- `/functions/v1/staff-admin`: create, reset, suspend, unsuspend, remove and list logins,
  same rules and answers as the old Supabase function.
- `/files/upload-url`, `/files/read-url`, `/files/remove`: HR-only (`is_full_access`). The
  browser uploads straight to Cloud Storage with a 15-minute signed link that refuses to
  overwrite and enforces the old size and type limits.

- `/intake/v1/careers`, `/intake/v1/contact`: the Legacy website's forms, no sign-in
  (`intake.mjs`). A careers application becomes a new application in HR › Recruitment, with
  its resume, photo and voice note saved under `applicant-files/web/<id>/` and
  `recordings/web/<id>/`, and every answer kept in `applications.web_form`. Any other form lands
  in HR › Website inbox (`website_messages`). Against spam: only the sites in
  `INTAKE_ORIGINS`; per-sender limits (3 applications an hour, 5 messages an hour) and 300
  forms an hour overall, from a salted hash of the IP in `intake.hits`; a hidden honeypot field
  and a minimum time to fill the form in (dropped quietly); files are checked by their first
  bytes and size, not their name; and, once `RECAPTCHA_SITE_KEY` is set, a reCAPTCHA
  Enterprise score.

Deploy a change:

```powershell
gcloud builds submit gcp/api --tag us-central1-docker.pkg.dev/software-flair/cloud-run-source-deploy/quasar-api:v3 --region us-central1
```

Then set that tag in `gcp/api/service.yaml` and run:

```powershell
gcloud run services replace gcp/api/service.yaml --region us-central1
```

## Database changes

New migrations still go in `supabase/migrations/`. Apply them with
`node gcp/db/setup.mjs <host> <postgres-password> <authenticator-password> [files]`
(run `npm install` in `gcp/` first). It records what it applied in `meta.migrations`, so it
only runs new files. The database takes no outside connections by default: add your IP for
the run with `gcloud sql instances patch quasar-db-us --authorized-networks=<ip>/32`, then remove
it again with `--clear-authorized-networks`.

## Live updates (chat and every other live list)

Supabase pushed database changes to the browser. Here `gcp/api/live.sql` puts a trigger on each
table in the `supabase_realtime` publication that calls `pg_notify('quasar_live', <table>)`,
and the API (`gcp/api/live.mjs`) holds one `LISTEN` per instance and streams the table names to
signed-in browsers at `GET /live` (server-sent events). Only names travel; the browser refetches
through PostgREST, so row-level security still decides what anyone sees. The API runs it at start-up and `setup.mjs` re-runs
`live.sql` after every migration, so a new table added to the publication goes live too. If the
stream drops, the app falls back to refetching every 10 seconds until it reconnects.

The API's request timeout is 3600 s so a stream can stay open; each stream ends after 50
minutes and the browser reconnects with a fresh token.

## Monthly cost, roughly

Cloud SQL about $26 plus storage and backups; Cloud Run, Cloud Storage and Identity Platform
(free up to 50,000 users) close to nothing at this size.
