// ESMNT OS · built on Quasar by Haze
/* Demo data for Products: the eight ESMNT products as the migration seeds them, and made-up
   customers, plans, subscriptions, users, flags, tickets and releases around them. Every company,
   person and email here is invented. */
import { addDays, todayYmd } from '../domain/dates'

type Row = Record<string, unknown>

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const PRODUCTS: Row[] = [
  { id: 'mokhtar', name: 'Mokhtar', tagline: 'Conversation intelligence for the Arabic market', category: 'Call intelligence', status: 'live', url: 'https://mokhtar.io', colour: '#7A6AF0', stack: 'supabase', connector: 'supabase', version: '1.8.2', launched_on: '2026-09-01' },
  { id: 'brft', name: 'BRFT', tagline: 'Outsourced sales teams and a sales CRM', category: 'Outsourced sales', status: 'live', url: 'https://getbrft.com', colour: '#00D26A', stack: 'other', connector: 'none', version: '1.2.0', launched_on: '2026-11-20' },
  { id: 'wrenchover', name: 'Wrenchover', tagline: 'A marketplace for small business sales in the trades', category: 'Business marketplace', status: 'beta', url: 'https://wrenchover.com', colour: '#00968E', stack: 'other', connector: 'none', version: '0.9.0' },
  { id: 'kaido', name: 'Kaidō', tagline: 'Agent infrastructure and multi-agent orchestration', category: 'Agent orchestration', status: 'building', url: '', colour: '#805CF0', stack: 'other', connector: 'none', version: '0.3.0' },
  { id: 'aleph', name: 'Aleph Suite', tagline: 'Operations and ERP for multi-branch organisations', category: 'Operations and ERP', status: 'beta', url: '', colour: '#FF8C28', stack: 'other', connector: 'none', version: '2.1.0' },
  { id: 'arben', name: 'Arben Analytics', tagline: 'Live dashboards and reporting on your own data', category: 'Analytics', status: 'beta', url: '', colour: '#EB2878', stack: 'other', connector: 'none', version: '1.4.1' },
  { id: 'quro', name: 'Quro', tagline: 'A clinic and patient platform built for compliance', category: 'Healthcare', status: 'beta', url: '', colour: '#2896DC', stack: 'other', connector: 'none', version: '1.0.3' },
  { id: 'bayn', name: 'Bayn AI', tagline: 'AI agents that speak Arabic and English', category: 'Voice and text AI', status: 'building', url: '', colour: '#6E5AFF', stack: 'other', connector: 'none', version: '0.2.0' },
]

/* id, name, price a month (0 = custom), billing, features */
const PLANS: Record<string, [string, string, number, 'month' | 'year' | 'custom', string[]][]> = {
  mokhtar: [['mokhtar-starter', 'Starter', 149, 'month', ['500 call minutes', '2 departments']], ['mokhtar-growth', 'Growth', 449, 'month', ['3,000 call minutes', 'All departments', 'WhatsApp']], ['mokhtar-enterprise', 'Enterprise', 0, 'custom', ['Unlimited minutes', 'Private deployment']]],
  brft: [['brft-pilot', '30-day pilot', 2400, 'month', ['2 to 3 reps', 'One KPI']], ['brft-team', 'Managed team', 5200, 'month', ['Openers and closers', 'Team lead', 'Daily reporting']]],
  wrenchover: [['wrenchover-buyer', 'Buyer Club', 99, 'month', ['Off-market deal flow', 'Alerts']]],
  aleph: [['aleph-branch', 'Per branch', 290, 'month', ['Inventory', 'HR', 'Finance']], ['aleph-annual', 'Annual, 10 branches', 29000, 'year', ['Everything', 'Onboarding']]],
  arben: [['arben-team', 'Team', 79, 'month', ['5 dashboards', '3 sources']], ['arben-business', 'Business', 249, 'month', ['Unlimited dashboards', 'SSO']]],
  quro: [['quro-clinic', 'Clinic', 199, 'month', ['Up to 5 doctors', 'Patient app']], ['quro-group', 'Group', 890, 'month', ['Many clinics', 'Audit trail']]],
  bayn: [['bayn-pilot', 'Pilot', 0, 'custom', ['One agent', 'Arabic and English']]],
  kaido: [],
}

const COMPANIES: [string, string, string][] = [
  ['Nabd Telecom', 'nabdtel.example', 'Jordan'], ['Sahara Retail', 'sahara-retail.example', 'Saudi Arabia'], ['Gulf Bright Insurance', 'gulfbright.example', 'UAE'],
  ['Petra Clinics', 'petraclinics.example', 'Jordan'], ['Cedar Logistics', 'cedarlog.example', 'Lebanon'], ['Nile Home Finance', 'nilehome.example', 'Egypt'],
  ['Atlas Motors', 'atlasmotors.example', 'Morocco'], ['Oasis Real Estate', 'oasis-re.example', 'UAE'], ['Zaytoun Foods', 'zaytoun.example', 'Jordan'],
  ['Lumen Dental Group', 'lumendental.example', 'Saudi Arabia'], ['Harbor Freight Partners', 'harborfp.example', 'United States'], ['Summit HVAC', 'summithvac.example', 'United States'],
  ['Falcon Air Cargo', 'falconcargo.example', 'Qatar'], ['Medina Pharma', 'medinapharma.example', 'Saudi Arabia'], ['Bluewave Hotels', 'bluewave.example', 'Oman'],
  ['Qasr Education', 'qasr-edu.example', 'Kuwait'], ['Riverstone Plumbing', 'riverstone.example', 'United States'], ['Andalus Fashion', 'andalus.example', 'Morocco'],
  ['Saffron Kitchens', 'saffron.example', 'Bahrain'], ['Orbit Fintech', 'orbitfin.example', 'UAE'], ['Hikma Labs', 'hikmalabs.example', 'Jordan'], ['Dune Energy', 'dune-energy.example', 'Saudi Arabia'],
]
/* which products each company uses, by index */
const USES: Record<number, string[]> = {
  0: ['mokhtar', 'arben'], 1: ['mokhtar', 'brft'], 2: ['mokhtar'], 3: ['quro', 'mokhtar'], 4: ['aleph'], 5: ['brft', 'mokhtar'], 6: ['arben'],
  7: ['brft'], 8: ['aleph', 'arben'], 9: ['quro'], 10: ['wrenchover'], 11: ['wrenchover'], 12: ['aleph'], 13: ['mokhtar', 'quro'], 14: ['arben'],
  15: ['bayn'], 16: ['wrenchover'], 17: ['brft'], 18: ['aleph'], 19: ['arben', 'mokhtar'], 20: ['quro'], 21: ['mokhtar'],
}
const FIRST = ['Sara', 'Khaled', 'Mona', 'Faisal', 'Layla', 'Yousef', 'Rana', 'Tamer', 'Nadia', 'Bilal', 'Hala', 'Majed', 'Reem', 'Adel', 'Joud', 'Ziad', 'Amal', 'Hadi', 'Lama', 'Samir']
const LAST = ['Haddad', 'Nasser', 'Aziz', 'Fares', 'Khoury', 'Saleh', 'Mansour', 'Hamdan', 'Rahal', 'Ghanem', 'Zein', 'Daher']

export function productTables(staff: string[]): Record<string, Row[]> {
  const r = rng(1797)
  const today = todayYmd()
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]
  const iso = (day: string, h = 10) => new Date(`${day}T${String(h).padStart(2, '0')}:00:00`).toISOString()
  const owners = staff.slice(0, 4)

  const products = PRODUCTS.map((p, i) => ({
    admin_url: '', owner_id: owners[i % owners.length], domain_expires: addDays(today, 40 + i * 37), ssl_expires: addDays(today, 12 + i * 19),
    notes: '', sort: i + 1, created_at: iso(addDays(today, -200)), updated_at: iso(addDays(today, -3)), launched_on: null, ...p,
  }))
  const plans = Object.entries(PLANS).flatMap(([product_id, list]) => list.map(([id, name, price_usd, billing, features], i) => ({ id, product_id, name, price_usd, billing, seats: null, features, active: true, sort: i })))

  const customers = COMPANIES.map(([name, domain, country], i) => {
    const first = pick(FIRST), last = pick(LAST)
    return { id: crypto.randomUUID(), name, domain, country, contact_name: `${first} ${last}`, contact_email: `${first.toLowerCase()}@${domain}`, owner_id: owners[i % owners.length], health: 'good', notes: '', created_at: iso(addDays(today, -Math.floor(20 + r() * 300))) }
  })

  const subscriptions: Row[] = []
  customers.forEach((c, i) => {
    for (const pid of USES[i] ?? []) {
      const ps = plans.filter(p => p.product_id === pid)
      if (!ps.length) continue
      const plan = pick(ps)
      const roll = r()
      const status = roll < 0.12 ? 'trial' : roll < 0.2 ? 'past_due' : roll < 0.25 ? 'cancelled' : 'active'
      const seats = plan.billing === 'month' && plan.price_usd < 500 ? 1 + Math.floor(r() * 8) : 1
      const monthly = plan.billing === 'year' ? plan.price_usd / 12 : plan.billing === 'custom' ? 1500 + Math.round(r() * 30) * 100 : plan.price_usd * seats
      const started = addDays(today, -Math.floor(15 + r() * 330))
      subscriptions.push({
        id: crypto.randomUUID(), customer_id: c.id, product_id: pid, plan_id: plan.id, status, seats, mrr_usd: Math.round(monthly * 100) / 100,
        started_on: started, renews_on: status === 'trial' ? null : addDays(today, Math.floor(2 + r() * 60)),
        trial_ends: status === 'trial' ? addDays(today, Math.floor(1 + r() * 13)) : null, cancelled_on: status === 'cancelled' ? addDays(today, -Math.floor(r() * 40)) : null,
        external_ref: `sub_${Math.floor(r() * 1e8).toString(36)}`, created_at: iso(started),
      })
    }
  })

  const product_users: Row[] = []
  for (const s of subscriptions) {
    const c = customers.find(x => x.id === s.customer_id)!
    const n = 2 + Math.floor(r() * 7)
    const seen = new Set<string>()
    for (let k = 0; k < n; k++) {
      const first = pick(FIRST), last = pick(LAST)
      const email = `${first}.${last}`.toLowerCase() + `@${c.domain}`
      if (seen.has(email)) continue
      seen.add(email)
      const roll = r()
      product_users.push({
        id: crypto.randomUUID(), product_id: s.product_id, customer_id: c.id, external_id: `u_${Math.floor(r() * 1e9).toString(36)}`,
        name: `${first} ${last}`, email, role: k === 0 ? 'admin' : pick(['member', 'member', 'manager', 'viewer']),
        status: s.status === 'cancelled' || roll < 0.05 ? 'suspended' : roll < 0.12 ? 'invited' : 'active',
        last_seen_at: roll < 0.12 ? null : new Date(Date.now() - Math.floor(r() * 20 * 86400000)).toISOString(), created_at: iso(s.started_on as string),
      })
    }
  }

  const flags: Row[] = [
    ['mokhtar', 'whatsapp_calls', 'Analyse WhatsApp voice notes as well as phone calls', 'plans', ['mokhtar-growth', 'mokhtar-enterprise'], []],
    ['mokhtar', 'maghrebi_v2', 'The new Maghrebi dialect model', 'customers', [], [customers[6].id, customers[17].id]],
    ['mokhtar', 'weekly_digest', 'Monday email digest for managers', 'all', [], []],
    ['arben', 'ai_summaries', 'Plain-language summary under each dashboard', 'off', [], []],
    ['aleph', 'multi_currency', 'Branches can trade in their own currency', 'plans', ['aleph-annual'], []],
    ['quro', 'patient_app_v2', 'The redesigned patient app', 'customers', [], [customers[3].id]],
    ['wrenchover', 'price_check_ai', 'AI first draft of a Price Check for the analyst', 'off', [], []],
    ['brft', 'crm_whatsapp', 'WhatsApp Business inside the BRFT CRM', 'all', [], []],
  ].map(([product_id, key, description, rollout, plan_ids, customer_ids], i) => ({
    id: crypto.randomUUID(), product_id, key, description, rollout, plan_ids, customer_ids, updated_by: owners[i % owners.length], updated_at: new Date(Date.now() - i * 2.3 * 86400000).toISOString(),
  }))

  const SUBJECTS: [string, string, string, string][] = [
    ['mokhtar', 'Gulf dialect transcripts missing words', 'Calls from our Riyadh branch come back with gaps in the transcript since Tuesday.', 'high'],
    ['mokhtar', 'Add a second admin', 'Please let Rana manage our departments too.', 'low'],
    ['mokhtar', 'Insights not reaching Customer Service', 'Complaints are detected but nothing lands in the CS queue.', 'urgent'],
    ['brft', 'Weekly report format', 'Can the daily report include connect rate per rep?', 'normal'],
    ['brft', 'Pilot KPI change', 'We want to switch the pilot KPI from meetings to qualified leads.', 'normal'],
    ['aleph', 'Stock count off at branch 3', 'Branch 3 shows negative stock for two SKUs after the transfer.', 'high'],
    ['arben', 'Connect our Postgres', 'How do we add a read replica as a source?', 'low'],
    ['quro', 'Appointment reminders sent twice', 'Patients got two SMS reminders this morning.', 'high'],
    ['quro', 'Export audit trail', 'Our regulator asked for the last 90 days of access logs.', 'normal'],
    ['wrenchover', 'NDA signing link expired', 'A buyer says the NDA link expired before they could sign.', 'normal'],
    ['arben', 'Dashboard slow to load', 'The sales dashboard takes 20 seconds since we added a filter.', 'normal'],
    ['mokhtar', 'Invoice address', 'Please change our billing address on the next invoice.', 'low'],
  ]
  const support_tickets = SUBJECTS.map(([product_id, subject, body, priority], i) => {
    const subs = subscriptions.filter(s => s.product_id === product_id)
    const c = customers.find(x => x.id === (subs.length ? pick(subs).customer_id : null))
    const created = new Date(Date.now() - (i * 9 + Math.floor(r() * 9)) * 3600000).toISOString()
    return {
      id: crypto.randomUUID(), ref: 1001 + i, product_id, customer_id: c?.id ?? null, requester_email: c?.contact_email ?? '', subject, body, priority,
      status: i < 7 ? (i % 3 === 2 ? 'pending' : 'open') : i < 10 ? 'solved' : 'closed', assignee: i % 4 === 3 ? null : owners[i % owners.length], created_at: created, updated_at: created,
    }
  })
  const support_replies = support_tickets.filter(t => t.status !== 'open').flatMap(t => [
    { id: crypto.randomUUID(), ticket_id: t.id, author_id: t.assignee ?? owners[0], body: 'Thanks for flagging this. We have reproduced it and are on it.', internal: false, created_at: new Date(Date.parse(t.created_at) + 3600000).toISOString() },
    { id: crypto.randomUUID(), ticket_id: t.id, author_id: owners[1], body: 'Root cause found in the overnight job; fix goes out with the next release.', internal: true, created_at: new Date(Date.parse(t.created_at) + 7200000).toISOString() },
  ])

  const releases: Row[] = [
    ['mokhtar', 'release', '1.8.2', 'Faster Gulf transcripts', 'Gulf dialect transcription is 30% faster and handles code-switching to English.', 'done', null, -2],
    ['mokhtar', 'incident', '', 'Customer Service routing delayed', 'Insights for Customer Service are queued but not delivered. We are replaying the queue.', 'investigating', 'major', 0],
    ['mokhtar', 'release', '1.8.0', 'WhatsApp voice notes', 'Voice notes from WhatsApp Business are analysed like calls.', 'done', null, -21],
    ['brft', 'release', '1.2.0', 'CRM: WhatsApp Business', 'Reps can message leads from the CRM.', 'done', null, -9],
    ['aleph', 'maintenance', '', 'Database upgrade', 'Aleph will be read-only for 20 minutes on Saturday at 02:00.', 'planned', 'minor', 3],
    ['aleph', 'release', '2.1.0', 'Branch transfers', 'Move stock between branches with a two-step approval.', 'done', null, -12],
    ['arben', 'release', '1.4.1', 'Postgres replicas as sources', '', 'done', null, -6],
    ['quro', 'incident', '', 'Duplicate SMS reminders', 'A retry sent some reminders twice. Fixed and monitoring.', 'monitoring', 'minor', -1],
    ['quro', 'release', '1.0.3', 'Audit trail export', 'Export 90 days of access logs as CSV.', 'done', null, -15],
    ['wrenchover', 'release', '0.9.0', 'Buyer verification', 'Buyers verify once and can request intros on any listing.', 'done', null, -18],
    ['kaido', 'release', '0.3.0', 'Shared memory preview', 'Agents can read a scoped shared memory.', 'done', null, -25],
    ['bayn', 'release', '0.2.0', 'Arabic voice agent pilot', '', 'done', null, -30],
  ].map(([product_id, kind, version, title, notes, status, severity, ago]) => ({
    id: crypto.randomUUID(), product_id, kind, version, title, notes, status, severity, happened_on: addDays(today, ago as number), created_by: owners[0], created_at: iso(addDays(today, Math.min(0, ago as number))),
  }))

  const product_audit = [
    ...subscriptions.slice(0, 6).map((s, i) => ({ action: 'subscriptions.insert', product_id: s.product_id, target: String(s.id).slice(0, 8), detail: s, ago: 30 - i * 3 })),
    ...flags.slice(0, 4).map((f, i) => ({ action: 'feature_flags.update', product_id: f.product_id, target: f.key, detail: { after: f }, ago: 8 - i })),
    ...releases.slice(0, 3).map((x, i) => ({ action: 'releases.insert', product_id: x.product_id, target: x.title, detail: x, ago: 2 - i * 0.3 })),
    { action: 'connector.sync', product_id: 'mokhtar', target: 'Mokhtar', detail: { users: product_users.filter(u => u.product_id === 'mokhtar').length }, ago: 0.2 },
  ].map((a, i) => ({ id: i + 1, at: new Date(Date.now() - (a.ago as number) * 86400000).toISOString(), actor_id: owners[i % owners.length], product_id: a.product_id, action: a.action, target: a.target, detail: a.detail }))

  return { products, customers, plans, subscriptions, product_users, feature_flags: flags, support_tickets, support_replies, releases, product_audit }
}

/* ---- product teams and a pipeline per product, as in 20261217130000_product_teams_and_pipelines.sql ---- */
/** the B2B SaaS stages every new pipeline starts with: name, colour, outcome, statuses */
export const PIPELINE_SHAPE: [string, string, 'won' | 'lost' | null, string[]][] = [
  ['Lead', '#8B8F99', null, ['New', 'Researching', 'Attempted']],
  ['Contacted', '#6AA2FF', null, ['Talking', 'Call back', 'Waiting on them']],
  ['Demo', '#B197FC', null, ['Demo booked', 'Demo done']],
  ['Trial', '#E3AA45', null, ['Trial started', 'Trial ending soon']],
  ['Proposal', '#F2C14E', null, ['Proposal sent', 'Negotiating']],
  ['Won', '#4CC38A', 'won', ['Signed', 'Onboarded']],
  ['Lost', '#F07167', 'lost', ['No budget', 'Went with someone else', 'No reply']],
]
/** a pipeline with its stages and statuses: what make_sales_pipeline() writes */
export function pipelineRows(id: string, name: string, color: string, product: string | null, sort: number) {
  const pipeline = { id, name, color, sort, active: true, visibility: product ? 'chosen' : 'everyone', viewers: [] as string[], product_id: product }
  const stages: Row[] = [], statuses: Row[] = []
  PIPELINE_SHAPE.forEach(([n, c, outcome, sts], i) => {
    const sid = crypto.randomUUID()
    stages.push({ id: sid, pipeline_id: id, name: n, color: c, sort: i + 1, active: true, outcome })
    sts.forEach((s, j) => statuses.push({ id: crypto.randomUUID(), stage_id: sid, name: s, sort: j + 1, active: true }))
  })
  return { pipeline, stages, statuses }
}

/** who is on which product's team, and a few made-up deals in each product's pipeline */
export function productSales(staff: string[], demoPerson: string) {
  const r = rng(17)
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)]
  const ROLES = ['lead', 'sales', 'support', 'dev', 'member']
  const product_team: Row[] = []
  PRODUCTS.forEach((p, i) => {
    const team = [staff[i % staff.length], staff[(i + 3) % staff.length], staff[(i + 5) % staff.length]]
    if (['mokhtar', 'brft', 'aleph'].includes(p.id as string)) team.push(demoPerson)
    ;[...new Set(team)].forEach((person, j) => product_team.push({ product_id: p.id, person_id: person, role: person === demoPerson ? 'lead' : ROLES[(i + j) % ROLES.length], added_by: demoPerson, added_at: new Date(Date.now() - (30 - i) * 86400000).toISOString() }))
  })
  const sales_pipelines: Row[] = [], sales_stages: Row[] = [], sales_statuses: Row[] = [], sales_records: Row[] = [], sales_activity: Row[] = []
  const lists: [string, string, string, string | null, number][] = [['esmnt', 'ESMNT', '#7357F6', null, 50], ...PRODUCTS.map((p, i) => [p.id as string, p.name as string, p.colour as string, p.id as string, 100 + i] as [string, string, string, string, number])]
  const COMPANIES = ['Northwind Clinics', 'Atlas Logistics', 'Juniper Retail', 'Cedar Schools', 'Falcon Telecom', 'Harbor Foods', 'Summit Realty', 'Oasis Hotels', 'Pioneer Motors', 'Lumen Insurance', 'Delta Pharma', 'Vista Banking', 'Orbit Media', 'Granite Builders', 'Sahara Travel']
  const CONTACTS = ['Layla Haddad', 'Omar Saleh', 'Rana Khoury', 'Fadi Nasser', 'Dima Odeh', 'Karim Barakat', 'Noor Shami', 'Zaid Qasem', 'Hala Tamimi', 'Sami Ajlouni']
  for (const [id, name, color, product, sort] of lists) {
    const { pipeline, stages, statuses } = pipelineRows(id, name, color, product, sort)
    sales_pipelines.push(pipeline); sales_stages.push(...stages); sales_statuses.push(...statuses)
    const team = product ? product_team.filter(t => t.product_id === product).map(t => t.person_id as string) : staff
    const n = product === 'kaido' || product === 'bayn' ? 3 : 6 + Math.floor(r() * 7)
    for (let i = 0; i < n; i++) {
      const stage = stages[Math.min(stages.length - 1, Math.floor(r() ** 1.3 * stages.length))]
      const sts = statuses.filter(s => s.stage_id === stage.id), owner = pick(team), rid = crypto.randomUUID(), ago = 1 + Math.floor(r() * 50)
      const created = new Date(Date.now() - ago * 86400000).toISOString()
      const company = pick(COMPANIES)
      sales_records.push({ id: rid, pipeline_id: id, stage_id: stage.id, status_id: pick(sts).id, name: pick(CONTACTS), company,
        phone: '', email: `hello@${company.toLowerCase().replace(/[^a-z]+/g, '')}.example`, source: pick(['Website', 'Referral', 'LinkedIn', 'Event', 'Outbound']),
        value: (2 + Math.floor(r() * 40)) * 500, owner, custom: {}, archived: false, created_by: owner, created_at: created, updated_at: created })
      sales_activity.push({ id: crypto.randomUUID(), record_id: rid, kind: 'created', body: `Added in ${stages[0].name}`, by_person: owner, at: created })
    }
  }
  return { product_team, sales_pipelines, sales_stages, sales_statuses, sales_records, sales_activity }
}
