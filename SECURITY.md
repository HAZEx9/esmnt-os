# ESMNT OS security

ESMNT OS holds staff and applicant records (HR files, CVs, pay), so it is built to deny by default.

## Controls in the code

| Area | Control | Where |
|---|---|---|
| Sign-in | Supabase Auth, invite-only (no self sign-up); two-step sign-in required, enforced in the database (`two_step_ok`); suspended logins banned and signed out | `supabase/migrations/20261217140000_supabase_native.sql` |
| Authorization | Row-level security on every table; the API runs queries as the signed-in person; nobody approves their own leave or deletes their own warnings; deals and clock rows below full access are today-only, at most ten deals a day; 15-second query limit | `supabase/migrations/` |
| Anonymous access | None to the database: calls without a valid sign-in are refused before PostgREST; the schema description is off | `server.mjs`, `service.yaml` |
| Login admin | HR manages ordinary logins; only an owner can touch an owner's login, only a user manager a user manager's; a password reset signs that login out everywhere; 12-character minimum | `supabase/functions/staff-admin` |
| Files | Private bucket, uniform access, public access blocked; HR-only signed links (15 min upload, 1 hour read) | `server.mjs` |
| Website forms | Origin allow-list, per-sender and global rate limits, honeypot, timing check, file type sniffing, optional reCAPTCHA | `supabase/functions/intake` |
| Browser | Frame blocking, nosniff and a strict referrer policy from the host; immutable caching for hashed files only | `app/public/.htaccess` |
| Audit | Login changes and file reads, uploads and removals logged as structured entries (`jsonPayload.audit = true`) | `server.mjs` |
| Secrets | Supabase function secrets only; nothing secret in git (the Supabase publishable key is public by design) | `supabase/DEPLOY.md` |
| Malware | Not on Supabase yet: uploads are checked by type and size but not virus-scanned (the Google Cloud ClamAV scanner in `gcp/scanner/` has no Supabase equivalent here) | |
| Monitoring | Every login change and refusal is written to the staff-admin function log; product changes to `product_audit` | Supabase > Edge Functions > Logs |
| Sign-in | Two-step sign-in (authenticator app) required for every login; 12-character passwords | `app/src/pages/TwoStep.tsx`, `app/src/lib/twoStep.ts` |
| Supply chain | CI scans history for secrets (gitleaks) and fails on high/critical package advisories; Dependabot weekly | `.github/` |
| Data | Supabase's daily backups for the project's plan; point-in-time recovery is a paid add-on | Supabase > Database > Backups |

Find all login audit entries in the Supabase logs explorer (edge function logs) with:

```
event_message like '%"audit":true%'   -- in the staff-admin function logs
```

## Reporting a problem

Tell Haze directly; do not open a public issue.
