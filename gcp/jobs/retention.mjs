// Quasar · daily data-disposal job (Cloud Run job `quasar-retention`, 06:30 Amman).
// Calls public.run_retention(): leads untouched for two years and website messages older than two
// years are deleted (FTC Safeguards Rule 16 CFR 314.4(c)(6)); the counts go to meta.retention_log
// and to Cloud Logging as an audit entry.
import pg from 'pg'
const c = new pg.Client({
  host: process.env.DB_HOST || '/cloudsql/software-flair:us-central1:quasar-db-us',
  user: 'postgres', password: process.env.DB_PASSWORD, database: 'quasar',
})
try {
  await c.connect()
  const { rows: [r] } = await c.query('select (public.run_retention()).*')
  console.log(JSON.stringify({ severity: 'NOTICE', audit: true, action: 'data.retention', message: 'retention run', ...r }))
} catch (e) {
  console.error(JSON.stringify({ severity: 'ERROR', action: 'data.retention', message: e.message }))
  process.exitCode = 1
} finally { await c.end().catch(() => {}) }
