// Quasar · sets up the Cloud SQL database and applies the schema.
// Usage: node gcp/db/setup.mjs <host> <postgres-password> <authenticator-password> [migration files...]
// With no files given it applies every supabase/migrations/*.sql not yet applied, in order.
// Each file runs in one transaction and is recorded in meta.migrations, so a rerun is safe.
import pg from 'pg'
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const [host, pgPassword, authPassword, ...only] = process.argv.slice(2)
if (!host || !pgPassword || !authPassword) {
  console.error('usage: node gcp/db/setup.mjs <host> <postgres-password> <authenticator-password> [files...]')
  process.exit(1)
}
const here = dirname(fileURLToPath(import.meta.url))
const migDir = join(here, '..', '..', 'supabase', 'migrations')
const ssl = { rejectUnauthorized: false }
const DB = 'quasar'

async function connect(database) {
  const c = new pg.Client({ host, user: 'postgres', password: pgPassword, database, ssl })
  await c.connect()
  return c
}

const admin = await connect('postgres')
if (!(await admin.query('select 1 from pg_database where datname = $1', [DB])).rowCount) {
  await admin.query(`create database ${DB}`)
  console.log('created database', DB)
}
const lit = authPassword.replace(/'/g, "''")
if ((await admin.query("select 1 from pg_roles where rolname = 'authenticator'")).rowCount) {
  await admin.query(`alter role authenticator with login noinherit password '${lit}'`)
} else {
  await admin.query(`create role authenticator with login noinherit password '${lit}'`)
  console.log('created role authenticator')
}
await admin.end()

const db = await connect(DB)
await db.query(readFileSync(join(here, '00_compat.sql'), 'utf8'))
await db.query('create schema if not exists meta; create table if not exists meta.migrations (name text primary key, applied_at timestamptz not null default now())')
const done = new Set((await db.query('select name from meta.migrations')).rows.map(r => r.name))

const files = (only.length ? only.map(f => basename(f)) : readdirSync(migDir).filter(f => f.endsWith('.sql'))).sort()
for (const f of files) {
  if (done.has(f)) { console.log('skip ', f); continue }
  const sql = readFileSync(join(migDir, f), 'utf8')
  try {
    await db.query('begin')
    await db.query(sql)
    await db.query('insert into meta.migrations (name) values ($1)', [f])
    await db.query('commit')
    console.log('apply', f)
  } catch (e) {
    await db.query('rollback')
    console.error('FAILED', f, '\n ', e.message, e.position ? `(at char ${e.position})` : '')
    process.exit(2)
  }
}
/* live updates: (re)attach the change notice to every table the app watches, new ones included */
await db.query(readFileSync(join(here, '..', 'api', 'live.sql'), 'utf8'))
console.log('live updates on')
/* the live-update triggers (gcp/api/live.sql), for any table added to the publication */
await db.query(readFileSync(join(here, '..', 'api', 'live.sql'), 'utf8'))
console.log('live triggers ready')
await db.end()
console.log('done')
