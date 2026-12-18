# Malware scanner

Cloud Run service `quasar-scanner` (private, internal ingress) runs ClamAV. Every file written to
`software-flair-quasar-files-us` (CVs, photos, voice notes, HR files, announcement files) fires the
Eventarc trigger `quasar-scan-uploads`; the scanner then:

- marks a clean file with metadata `scan=clean`, `scannedAt`, `engine`;
- copies an infected file to `software-flair-quasar-quarantine-us` (kept 180 days), deletes it from
  the files bucket, and logs an `ALERT` with `jsonPayload.action="file.infected"`, which the alert
  policy "Quasar security: malware found in an upload" emails.

Cloud Scheduler: `quasar-scanner-refresh` (every 3 hours) fetches new virus definitions;
`quasar-scanner-sweep` (Sundays 04:00 Amman) scans anything not yet marked, e.g. after an outage.

Accounts: runs as `quasar-scanner@` (object admin on the two buckets only); Eventarc and Scheduler
call it as `quasar-scanner-invoker@` (run.invoker on this service, eventarc.eventReceiver).

Deploy a change:

```powershell
gcloud builds submit gcp/scanner --tag us-central1-docker.pkg.dev/software-flair/cloud-run-source-deploy/quasar-scanner:vN --region us-central1
gcloud run deploy quasar-scanner --image us-central1-docker.pkg.dev/software-flair/cloud-run-source-deploy/quasar-scanner:vN --region us-central1
```

Settings: 2 CPU, 4 GiB, min 1 / max 2 instances, concurrency 4, timeout 600 s (about $25–35 a month).
Files up to 250 MB are scanned. Test with the EICAR test string (Windows Defender deletes it on a PC,
so upload it from Cloud Shell or Cloud Build).
