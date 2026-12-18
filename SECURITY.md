# Quasar security

Quasar holds staff and applicant records (HR files, CVs, pay), so it is built to deny by default.

## Controls in the code

| Area | Control | Where |
|---|---|---|
| Sign-in | Identity Platform, invite-only (no self sign-up); suspended logins refused on every call | `gcp/api/server.mjs` |
| Authorization | Row-level security on every table; the API runs queries as the signed-in person; nobody approves their own leave or deletes their own warnings; deals and clock rows below full access are today-only, at most ten deals a day; 15-second query limit | `supabase/migrations/` |
| Anonymous access | None to the database: calls without a valid sign-in are refused before PostgREST; the schema description is off | `server.mjs`, `service.yaml` |
| Login admin | HR manages ordinary logins; only an owner can touch an owner's login, only a user manager a user manager's; a password reset signs that login out everywhere; 12-character minimum | `server.mjs` |
| Files | Private bucket, uniform access, public access blocked; HR-only signed links (15 min upload, 1 hour read) | `server.mjs` |
| Website forms | Origin allow-list, per-sender and global rate limits, honeypot, timing check, file type sniffing, optional reCAPTCHA Enterprise | `gcp/api/intake.mjs` |
| Browser | CSP with hashed inline scripts, HSTS, frame blocking, nosniff, Permissions-Policy; API CORS limited to Quasar's own origins | `deploy/cloudrun/`, `server.mjs` |
| Audit | Login changes and file reads, uploads and removals logged as structured entries (`jsonPayload.audit = true`) | `server.mjs` |
| Secrets | Secret Manager only; nothing secret in git (the Identity Platform browser key is public by design) | `gcp/README.md` |
| Containers | API and web app run as non-root users | `gcp/api/Dockerfile`, `deploy/cloudrun/Dockerfile` |
| Malware | Every upload scanned by ClamAV; infected files quarantined and alerted | `gcp/scanner/` |
| Monitoring | Alert emails: permission or secret changes, database changes, sign-in settings, login admin, malware, API errors and attack spikes; audit logs kept 1 year in the `security-audit` log bucket | Cloud Monitoring |
| Sign-in | Two-step sign-in (authenticator app) required for every login; 12-character passwords | `app/src/pages/TwoStep.tsx`, `server.mjs` |
| Supply chain | CI scans history for secrets (gitleaks) and fails on high/critical package advisories; Dependabot weekly | `.github/` |
| Data | Cloud SQL daily backups at 06:00 Amman (03:00 UTC), stored across US regions, 7 kept, point-in-time recovery 7 days; restore tested 8 Dec 2026 (9 minutes, all rows matched); deletion protection on; no authorized networks | `gcp/README.md` |

Find all audit entries in Cloud Logging with:

```
resource.type="cloud_run_revision" AND resource.labels.service_name="quasar-api" AND jsonPayload.audit=true
```

## Reporting a problem

Tell Haze directly; do not open a public issue.
