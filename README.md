# ESMNT OS

The staff ERP and admin console for ESMNT and every ESMNT product, at **os.esmnt.com**.

One place to run the company (people, time, leave, pay, commission, recruitment, learning,
announcements, chat) and every product (customers, plans, product users, feature flags,
support, releases, and a sales pipeline per product and brand). Mokhtar is the first product
connected live. Built on Quasar.

The app is in `app/`: React 19 and TypeScript with Vite. The backend is Supabase: Postgres
with row-level security on every table, Supabase Auth with required two-step sign-in, Storage,
Realtime and three edge functions.

---

## Running it

Needs Node 24 or later.

```bash
cd app
npm install
npm run dev        # http://localhost:5173, against the Supabase project in app/.env
npm run dev:demo   # http://localhost:5175, made-up data in the browser, no login needed
npm test           # the rules: pay, time, leave, commission, products (Vitest)
npm run build      # type-checks, then writes the static site to app/dist/
```

`app/.env` holds the Supabase URL and publishable key. Both are public by design: a browser
can only ask, and row-level security decides what it gets. In the demo, add `?demo-reset` to
any address to start the data over.

## Backend

```
supabase/
├── migrations/        the whole database, in order (tables, rules, roles, pipelines, jobs)
├── functions/
│   ├── staff-admin/   create, reset, suspend and remove staff logins; reset two-step
│   ├── product-admin/ reach into a product's own backend (Mokhtar today)
│   └── intake/        the public door for the website's careers and contact forms
├── esmnt/first_owner.sql   adds the first owner to a fresh database
├── config.toml
└── DEPLOY.md          step by step: push, first owner, functions, secrets, app
```

Two-step sign-in is enforced in the database: a password-only session reaches nothing but its
own profile until an authenticator code is entered. Secrets (the Mokhtar service role key and
the like) live only in Supabase function secrets, never in this repository.

## Hosting

`npm run build` in `app/` and upload `app/dist/` to the os.esmnt.com subdomain on Hostinger.
The included `.htaccess` sends every page address to `index.html`, so links and refreshes work.
Served over HTTPS the app is installable (Chrome and Edge install button, Safari's Add to Home
Screen), with the ESMNT OS icon.

## Layout

```
app/src/
├── domain/      the rules, as plain functions with tests beside them
├── data/        queries and changes, one file per area (TanStack Query + supabase-js)
├── pages/       one folder per area: ops, hr, books, sales, products, comms, it, admin
├── layout/      the shell, sidebar and navigation
├── components/  shared pieces, including the animated ESMNT OS logo (Brand.tsx)
├── lib/         sign-in, two-step, the Supabase client
└── demo/        the in-browser fake backend for dev:demo and the preview
```

Roles and powers decide what each person sees: owners see everything; everyone else gets the
pages and powers of their role, plus or minus per-person changes. Staff can also be put on a
product's team, which opens that product and its pipeline for them.

`gcp/` and `deploy/cloudrun/` are the Google Cloud backend ESMNT OS grew out of. The app still
runs against it when `VITE_SUPABASE_URL` is empty, but ESMNT OS uses Supabase.

See `SECURITY.md` for the controls in the code.
