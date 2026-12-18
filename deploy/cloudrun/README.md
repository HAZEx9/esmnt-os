# Quasar on Google Cloud Run

The app is served from the Cloud Run service `quasar` in the Tida project `software-flair`,
region `us-central1`: <https://quasar-924179754878.us-central1.run.app>.

It is the built static app (`app/dist`) inside a small nginx image. Every unknown address
falls back to `index.html`.
The API, database, logins and files are on Google Cloud too: see `gcp/README.md`.

## Deploy

From the repo root, signed in to gcloud as an account with admin on the project
(`gcloud auth login lex@tidasolution.com`), with `app/.env` in place:

```powershell
.\deploy\cloudrun\deploy.ps1
```

It runs `npm ci` and `npm run build`, stages `dist/` with the `Dockerfile` and `nginx.conf`,
and runs `gcloud run deploy --source`, which builds the image with Cloud Build. The service
scales to zero when idle (max 3 instances, 256 MiB).

## Still to do

- Tida reviews the repo and approves the site before it goes on `quasars.app`.
- Map `quasars.app` to the service (Cloud Run domain mapping, or a load balancer).
- Optional: deploy from GitHub Actions on every merge to main.
