# QUASAR

Sales-floor operations for Legacy — desks, people, time, pay, commission and learning.

It covers the working day end to end: who sits where, who is clocked in, who is on break,
what closed today, what that is worth, what is owed at the end of the month, what the
company made, and what everyone is meant to know on their first day.

The app is in `app/`: React and TypeScript, built with Vite, on Google Cloud: a Postgres
database (Cloud SQL) with row-level security behind our own API, Identity Platform logins and
Cloud Storage for files (see `gcp/README.md`). Every page has its own address (`/ops/today`,
`/books/payroll`, `/it/floor-plan` …).

---

## Running it

Needs Node 24 or later.

```bash
cd app
npm install
npm run dev
```

That serves the app on <http://localhost:5173> and reloads as you edit. `.claude/launch.json`
runs the same thing for Claude Code as `quasar-app`.

To work without a login or a database, run `npm run dev:demo` instead (<http://localhost:5175>).
It signs you in as Hasan (an owner, so every page is open) against a made-up floor kept in the
browser (`src/demo/`). Edits stick across reloads; add `?demo-reset` to any address to start the
data over. A normal build never includes it.

```bash
npm test          # the rules: pay, time, leave, commission, the floor, the course (Vitest)
npm run build     # type-checks, then writes the static site to app/dist/
```

`app/.env` names the API on Google Cloud and the Identity Platform browser key. Both values are
public — they only let a browser ask; row-level security in the database decides what it gets.

### Hosting

Quasar runs on Cloud Run in Google Cloud (`software-flair`, `us-central1`): the web app as
the `quasar` service (`deploy/cloudrun/`: nginx serves `app/dist/` and sends every unknown
address to `index.html`, so a page link or a refresh works) and the API as `quasar-api`
(`gcp/api/`). How to deploy each is in `deploy/cloudrun/README.md` and `gcp/README.md`.
Logins are made with a password by HR, so no emailed link depends on where the app lives.

Served over HTTPS it is **installable**: Chrome and Edge show an install button in the
address bar, Safari on iPhone and iPad has *Share › Add to Home Screen*.

## What is in the box

```
QUASAR/
├── app/                        the app
│   ├── src/
│   │   ├── domain/             the rules, as plain functions with tests beside them
│   │   │                       (people, time, sales, pay, floor, course, constants, backup)
│   │   ├── data/               reading and writing the database (React Query + live updates)
│   │   ├── pages/              one folder per group: ops, hr, books, it, admin
│   │   ├── layout/             the top bar, side menu, bell and the group/section list (nav.ts)
│   │   ├── components/         the in-app form (ask), toasts, icons, the Quasar marks
│   │   ├── lib/                the API client (Google Cloud), sign-in and the theme
│   │   └── styles/             design tokens and one stylesheet per area
│   ├── public/                 icons and the install manifest
│   └── .env                    where the API is, and the login project's browser key
├── gcp/                        Google Cloud: the API (gcp/api), database setup (gcp/db)
├── deploy/cloudrun/            building and deploying the web app to Cloud Run
├── supabase/migrations/        the database: tables, row-level security, functions
│                               (the folder keeps its old name; gcp/db/setup.mjs applies it)
├── brand/                      the Quasar mark as supplied
└── .claude/launch.json         dev-server config for Claude Code
```

---

## Getting around

One bar across the top: the **Q** button, then five groups — **Books**, **HR**, **IT**,
**Operations**, **Admin** — and on the far right **your own clock**: where you are (not in,
on shift, on a break, clocked out), when you punched, time worked so far, the four break
buttons and the Clock in / Clock out button. It is the same row you get on Operations › Today,
boiled down and kept in view wherever you are in the app, built from the same functions so the
two can never disagree about which break is open.

Open a group and its sections appear down the left with their icons. At the foot of that rail
sit the notification bell and your account button (change password, sign out).

Each working group carries its own colour, and the side rail and the active tab take it, so
a glance at the screen tells you which part of the business you are in. Admin stays neutral
because it is not a place you work.

| Group | Colour | What is in it |
|---|---|---|
| **Books** | magenta | What you are owed, P&L, Money out, Payroll, Approvals, Docs |
| **HR** | green | Directory, Conduct, L&D, Timesheet, Leave |
| **IT** | blue | Floor plan, Tickets |
| **Operations** | orange | Today, Occupancy, Plus, Commission, Wheel, Announcements |
| **Admin** | neutral | Appearance, Apps, Shift, Data |

The four hues are checked pairwise — normal vision and all three kinds of colour blindness —
against the surface they sit on, and light and dark have their own sets rather than one being
a flip of the other. Nothing in the app depends on colour alone: every tab carries its name
and its own icon.

**The default look is Legacy's own** — the navy, blue-to-teal gradient and LC mark from the
brand, carried from the sign-in screen through the whole app: gradient pill buttons, Poppins
headings, teal focus rings. Surfaces stay quiet so the group hues and the three status
colours still catch the eye. Admin › Appearance switches a device to a light version of the
same palette.

## Who sees what

Everyone signs in with an email and password, and the login decides who you are — the
account button at the bottom left shows who, and has *Change password* and *Sign out*.
Accounts are invite-only: a supervisor or payroll creates them in HR (see *Logins*).

Identity drives three permission checks:

| Check | How it is decided | What it unlocks |
|---|---|---|
| **Owner** | the `owner` flag on a person, set in HR by another owner (Hamzeh and Hasan) | everything below, whoever reports to them |
| **Supervisor** | an owner, or somebody in HR reports to you | Conduct, assigning courses and mandatory Saturdays, setting Training/Meeting, seeing the whole floor's time |
| **Payroll right** | the `payroll` flag on a person, set in HR | filing commission and basic pay |
| **Full floor access** | supervisor **or** payroll right | P&L, Money out, Admin › Shift and Data, editing the directory, seeing anyone's wheel |

A sales agent sees their own desk in green on the floor plan, where other reps are sitting,
their own time and pay, the leaderboard, and the courses they are on. The directory is
read-only to them, and they cannot add people or move anyone on the chart.

Progress, pay and conduct are always read *per person* — a supervisor looking at a rep's
row sees that rep's figures, not their own.

---

## The groups

### IT
The floor plan — 52 desks drawn to the real room, drag to pan, scroll to zoom. Each desk
holds an equipment checklist (PC, monitors, headset, chair and so on, with different
profiles for agent desks, offices and reception), an asset tag, a note and an assigned
agent. Desk assignment happens here and nowhere else. **Tickets** is where anyone raises
a fault against a desk.

### HR
The **Directory** is an org chart you can drag people around to re-parent. A person
carries their name, alias, job title, manager, shift, mission-control badge, contact
details and the payroll flag. **Conduct** holds warnings and suspensions. **Timesheet** is
the month, with worked time, shortfall and overtime. **Leave** is where you request and
approve — leave only counts against a balance once approved.

**L&D** is a course catalogue and who is on what. Supervisors build the catalogue and assign; everyone
marks their own progress. "Time in training" is not self-reported — it is the time actually
clocked in the Training status on the floor.

The induction course, **Welcome to Legacy**, is generated from the app's own constants
rather than written out, so it can never drift from what the floor actually does — change
a shift time or a commission tier and the course says the new one the same day. It also
plays **as a game**: nine levels, one per chapter, each locked behind the one before, three
lives a chapter, and a 40-question final boss drawn evenly from every chapter once they are
all cleared. Beating the boss marks the course done. 81 questions, all generated from the
same constants, with the wrong answers lifted from elsewhere in the same course.

### Operations
**Today** is clock in and out (reps do their own; nobody may do it for anyone else), breaks,
and the supervisor-set Training and Meeting statuses. **Occupancy** shows who is on the floor
and who is off it, by desk, coloured by break type.

**Plus** is where a rep logs a close: +1 through +10, one at a time through the day, with
the deal id, client id, a title, the deal type (IB / OB / Referral / Fish / One call close
— a Fish names the rep it was fished from), anyone who helped, tags, an optional GIF, and a
sound. **Commission** shows expected earnings, the tier, and the month's deals as a table.
**Wheel** unlocks once a spin is earned.

**Announcements** are company notices, pinned or not, tagged (Company holiday, General info and so on) with the
pin border taking the tag's colour. A company holiday carries a date and feeds the calendar.

### Books
**What you are owed** — basic, overtime, commission, wheel winnings, deductions, per month.
**P&L** — the company books (owners only): revenue, cost, profit, dividends, and charts.
**Money out** — the outgoing ledger. **Payroll** — where basic pay is set and commission is
filed. **Approvals** — Hasan files, Hamzeh approves, nothing counts until it does.
**Docs** — the commission rules, generated from the constants so they cannot go stale.

### Admin
**Appearance** is the light/dark toggle. **Apps** hides groups this site does not use — Admin
itself can never be hidden. **Shift** holds the shift times, the late grace period and the
exchange rate, and **Data** the backup, the restore and the floor-plan reset; both are
limited to full floor access because they change company-wide rules.

---

## The rules it encodes

### Jordanian Labour Law No. 8 of 1996

Cited by article in the source, taken from the Ministry of Labour text rather than memory.

| Rule | Value | Article |
|---|---|---|
| Max working hours | 8 a day, 48 a week | 56(A) |
| Max span on site | 11 hours including rest | 56(B) |
| Overtime, ordinary day | ≥ 125% of normal rate, with consent | 59(A) |
| Overtime, weekly/public holiday | ≥ 150% | 59(B) |
| Weekly rest day | Friday by default; a Mon–Fri week makes it Sunday | 60(A) |
| Annual leave | 14 days, 21 after five successive years | 61(A) |
| Sick leave | 14 days on a doctor's report, renewable by 14 | 65 |
| Paternity / pilgrimage / labour education | 3 days / 14 days / 14 days | 66 |
| Maternity | 10 weeks, at least six after delivery | 70 |
| Paid nursing hour | 1 hour a day for a year | 71 |
| Suspension | max 3 days a month, employee heard first | 48(A) |
| Dismissal without notice | after two prior written notifications | 28(D) |

Hourly rate for overtime is basic ÷ 240 (30 days × 8 hours). Every figure in the app is
**gross** — tax and social security are not applied anywhere.

### Shifts and the working day

Three shifts, nine hours on site each: **A** 16:00–01:00, **B** 18:00–03:00,
**C** 20:00–05:00. Monday to Friday, plus two Saturdays a month that only Hamzeh or Hasan
can assign. Shifts cross midnight, and punches are filed under the date the shift *started*.

Nine hours on site less 75 minutes of unpaid break gives a full working day of **7h 45m**,
which is what basic pay is measured against. Basic is reduced only for scheduled time not
worked that approved leave did not cover. Clocking in more than 15 minutes late costs an
hour of annual leave.

### Breaks

75 minutes a shift, unpaid, in four pieces: **RR 15**, **Break 1 15**, **Break 2 15**,
**Lunch 30**. Each is started and stopped by the rep, and only the time actually taken comes
off — come back early and you keep the difference.

- In the first two hours only the RR is open; nothing is available in the last two hours.
- At most two people off the floor at once.
- Break 1 must be finished before Break 2 opens.
- Training and Meeting are set by a supervisor, are paid, and do not touch the allowance.
- Running a break under somebody else's name is a written warning, and the app says so.

### Commission

Paid in **USD** on cleared deals. The band reached sets the rate for **every** deal that
month, not just the ones above the line — so the tenth deal of a month is worth far more
than the ninth.

| Deals | Per deal | Month at the threshold |
|---|---|---|
| 1–9 | $30 | — |
| 10–19 | $40 | $400 |
| 20–29 | $50 | $1,000 |
| 30–39 | $60 | $1,800 |
| 40–49 | $70 | $2,800 |
| 50+ | $85 | $4,250 |

Commission is filed by whoever holds the payroll right, approved by that filer's own
manager, and counts for nothing until it is. Basic pay and deductions are in **JOD**; the
two currencies are shown apart, never blended, and any all-in figure states the rate it
used (0.709 JOD to the dollar by default, editable in Admin › Shift).

### Conduct

A **documented verbal warning** is a record of a conversation and affects nothing else.

A **written warning** counts. Three live ones are grounds for dismissal without notice, and
each one that stands docks **10% of commission** — a deduction **capped at 25%** however
many are live, so at least 75% of what was earned is always paid. It reaches commission and
nothing else: basic pay, overtime and leave are untouched, and suspended days simply come
off the roster. Warnings age out after twelve months.

### The wheel

Every 5 OB or Fish closes earns one spin, counted across the whole record rather than per
month. Eight slices: 5 / 10 / 15 / 20 / 25 / 50 JOD, **Extra 15 min break**, and
**Lunch on the house**. Cash is paid with that month's wages; break minutes come off the
unpaid hour on a later shift, so the time is paid. A rep can only spin their own wheel;
Hamzeh and Hasan can see anyone's.

### P&L and dividends

Revenue and cost are entered by hand; payroll cost is computed from what everyone is
actually owed, so the biggest line cannot drift from the Pay app. Dividends are declared
monthly against that month's profit — **Abe 60%, Hamzeh 30%, Hasan 10%** — with **20%**
retained into a tracked business bank balance. Money out is its own ledger. Visible only
to holders of full floor access.

---

## The database

Every kind of record has its own table — people, clock days, breaks, leave, deals, spins,
filings, warnings, courses, announcements, tickets, notifications, P&L lines and so on — and
**row-level security** decides, record by record, who may read or change it, whatever the
page does. The rules are the app's own: a rep reads and changes their own time and deals,
supervisors and payroll the whole floor's, owners everything; a rep sees only the kit at
their own desk. The wheel is spun by the database (`spin()`), so nobody can pick their prize.

Changes reach other screens within a few seconds: chat is pushed instantly by the API, other
live tables refresh while the tab is open (see `gcp/README.md`).

### Logins

- **Everyone**: HR › Directory › open the person › *App login* › **Create login**. Give them
  the email and the suggested password; they can change it from the account button. The same
  box sets a new password or removes the login.
- Logins live in Identity Platform and are invite-only: nobody can sign themselves up. A new
  login must set its own password on first sign-in.
- Owners and holders of *Manage users* can also manage every login from Admin › Users.

### Backing up and bringing data across

Admin › Data:

- **Download backup** saves every table you may read as one JSON file: people, time, pay,
  conduct, HR files, recruitment, sales, chat, requests, announcements, courses, the books,
  IT, roles and settings. Uploaded files (CVs, recordings, scans) stay in Cloud Storage and
  are not in the file; the database itself is also backed up daily by Cloud SQL.
- **Export inventory** and **Reset floor plan** for IT.

---

## Changing the rules

The numbers live in `app/src/domain/constants.ts` (and `pay.ts` for the owners and
retention), each in one place. Change one and everything that quotes it — Books › Docs, the
induction course, the quiz, the calculations — follows; `npm test` says if a rule broke.

| Constant | Default | What it sets |
|---|---|---|
| `GROUPS` (layout/nav.ts) | 5 groups | the groups, their sections, icons and who sees them |
| `BREAKS` | RR/B1/B2/Lunch | break names, lengths and order |
| `BREAK_EDGE` | 120 | minutes at each end of a shift with no breaks |
| `FLOOR_OUT_MAX` | 2 | how many may be off the floor at once |
| `DEAL_TIERS` | 6 bands | commission bands and rates |
| `SPIN_TYPES` / `SPIN_EVERY` | OB, Fish / 5 | what earns a spin, and how many |
| `WHEEL_PRIZES` | 8 slices | what the wheel pays (also in the `spin()` function) |
| `COMM_DOCK_EACH` / `COMM_CAP` | 0.10 / 0.25 | commission docked per live written warning, and the ceiling |
| `WARN_LIMIT` / `WARN_WINDOW_M` | 3 / 12 | warnings to dismissal, and how long they live |
| `SUSP_MAX_MONTH` | 3 | suspension days a month (Art. 48(A)) |
| `OWNERS` / `RETAIN_PCT` | 60/30/10 / 20 | dividend split, and profit retained into the bank |
| `OT_DIVISOR` | 240 | hours a month for the hourly rate |
| `JLL` | — | the labour-law figures, each with its article |

Shift times, the grace period, the lateness penalty and the dollar rate are set in
Admin › Shift.

---

## Known limitations

- **Public holidays** come from Company holiday announcements; there is no separate list.
- **A fully absent month** still pays about a third of basic: missed hours are deducted at
  basic ÷ 240, but a month is only about 163 scheduled hours.

