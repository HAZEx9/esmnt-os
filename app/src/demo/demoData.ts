// Quasar · designed and built by Haze
/* Demo mode's starting data: a small sales floor with about ten weeks of history, dated
   from today so it always looks current. Made up from a fixed seed, so every fresh start
   (?demo-reset) gives the same floor. Nothing here is real. */
import { productSales, productTables } from './productsDemo'
import { addDays, dowOf, fromYmd, periodOf, todayYmd, ymd } from '../domain/dates'
import { DEAL_TIERS, type DealType } from '../domain/constants'

export type Tables = Record<string, Record<string, unknown>[]>

/** who the demo signs in as: Hasan, an owner, so every page is open */
export const DEMO_PERSON = 'hasan'

/* mulberry32: small, fast, and the same numbers every time */
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const SHIFTS = [
  { id: 'a', name: 'Shift A', start_time: '16:00:00', end_time: '01:00:00', sort: 1 },
  { id: 'b', name: 'Shift B', start_time: '18:00:00', end_time: '03:00:00', sort: 2 },
  { id: 'c', name: 'Shift C', start_time: '20:00:00', end_time: '05:00:00', sort: 3 },
]

/* id, name, title, manager, shift, how many closes a day they tend to make */
const STAFF: [string, string, string, string | null, string, number][] = [
  ['hamzeh', 'Hamzeh', 'CEO', null, 'a', 0],
  ['hasan', 'Hasan', 'COO', null, 'a', 0],
  ['lina', 'Lina Haddad', 'Team lead', 'hasan', 'a', 0.6],
  ['omar', 'Omar Khalil', 'Team lead', 'hasan', 'b', 0.6],
  ['rania', 'Rania Saleh', 'HR officer', 'hamzeh', 'a', 0],
  ['tariq', 'Tariq Nasser', 'IT support', 'hasan', 'b', 0],
  ['yazan', 'Yazan Odeh', 'Sales agent', 'lina', 'a', 1.9],
  ['dana', 'Dana Mansour', 'Sales agent', 'lina', 'a', 1.6],
  ['karim', 'Karim Abbadi', 'Sales agent', 'lina', 'a', 1.2],
  ['noor', 'Noor Qasem', 'Sales agent', 'lina', 'a', 2.2],
  ['sami', 'Sami Hijazi', 'Sales agent', 'lina', 'a', 0.9],
  ['leen', 'Leen Khoury', 'Sales agent', 'lina', 'a', 1.4],
  ['faris', 'Faris Tamimi', 'Sales agent', 'omar', 'b', 1.0],
  ['maya', 'Maya Shami', 'Sales agent', 'omar', 'b', 1.7],
  ['zaid', 'Zaid Rawashdeh', 'Sales agent', 'omar', 'b', 1.1],
  ['huda', 'Huda Barakat', 'Sales agent', 'omar', 'b', 1.5],
  ['ahmad', 'Ahmad Zoubi', 'Sales agent', 'omar', 'b', 1.3],
  ['salma', 'Salma Ajlouni', 'Sales agent', 'omar', 'b', 1.8],
  ['basel', 'Basel Hourani', 'Sales agent', 'omar', 'c', 1.2],
]
const ON_FLOOR = STAFF.filter(s => s[2] !== 'CEO' && s[2] !== 'COO')
const AGENTS = STAFF.filter(s => s[5] >= 1)

const CLIENTS = ['Al Noor Trading', 'Petra Logistics', 'Zarqa Motors', 'Amman Dental Care', 'Jabal Hotels', 'Aqaba Marine',
  'Levant Foods', 'Dead Sea Spa Co.', 'Irbid Pharma', 'Madaba Crafts', 'Rum Tours', 'Ajloun Farms', 'Salt Textiles',
  'Karak Builders', 'Jerash Media', 'Mafraq Energy', 'Wadi Tech', 'Sweifieh Optics', 'Abdoun Fitness', 'Shmeisani Legal']
const PRODUCTS = ['Starter plan', 'Business plan', 'Premium plan', 'Annual renewal', 'Upgrade to Premium', 'Add-on seats', 'Support bundle']
const DEAL_MIX: [DealType, number][] = [['IB', 0.35], ['OB', 0.3], ['Referral', 0.1], ['OCC', 0.15], ['Fish', 0.1]]

const DESK_X = [49.8, 52.9, 56.0, 65.2, 68.4]
const DESK_Y = [24.6, 33.1, 38.1, 46.6, 51.6, 60.1, 65.1, 73.6, 78.6, 86.4]
const ITEMS = ['PC', 'PC power', 'Monitor 1', 'Monitor 2', 'Screen 1 power', 'Screen 2 power', 'HDMI 1', 'HDMI 2', 'Keyboard', 'Mouse', 'Mouse pad', 'Headset', 'LAN cable', 'Chair']
const OFFICE_ITEMS = ['PC', 'PC power', 'Monitor 1', 'Screen 1 power', 'HDMI 1', 'Keyboard', 'Mouse', 'Mouse pad', 'Headset', 'LAN cable', 'Chair']

const pad = (n: number) => String(n).padStart(2, '0')
const hhmm = (min: number) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}:00` }
const toMin = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5)
const at = (day: string, time: string) => new Date(`${day}T${time.slice(0, 5)}:00`).toISOString()

const GAMES = ['/games/chess', '/games/snake', '/games/lantern-run', '/games/rock-drift', '/games/letterlock', '/games/hop-lane']

export function seedTables(): Tables {
  const r = rng(20261027)
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)]
  const between = (a: number, b: number) => a + Math.floor(r() * (b - a + 1))
  const today = todayYmd()
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes()
  const thisMonth = periodOf(today)
  const lastMonthDay = addDays(`${thisMonth}-01`, -1)
  const lastMonth = periodOf(lastMonthDay)
  const shiftOf = (id: string) => SHIFTS.find(s => s.id === id)!
  const nth = (n: number) => r() < n % 1 ? Math.ceil(n) : Math.floor(n)

  /* ---------------------------------------------------------------- people */
  const people = STAFF.map(([id, name, title, mgr, shift]) => ({
    id, name, alias: null, title, manager_id: mgr, shift_id: shift,
    badge: null, email: `${id}@esmnt.test`,
    phone: `+962 7${between(7, 9)} ${between(100, 999)} ${between(1000, 9999)}`,
    dob: `${between(1984, 2002)}-${pad(between(1, 12))}-${pad(between(1, 28))}`,
    start_date: addDays(today, -between(60, 900)), note: null,
    payroll: id === 'hasan' || id === 'rania' ? true : null,
    owner: id === 'hamzeh' || id === 'hasan',
    status: 'active' as 'active' | 'left', end_date: null as string | null, left_reason: '',
    created_at: new Date(Date.now() - 90 * 864e5).toISOString(), updated_at: new Date().toISOString(),
  }))

  /* people who have left: kept on record, off the floor */
  const formerRows: [string, string, string, string | null, number, number, string][] = [
    ['majd', 'Majd Sweis', 'Sales agent', 'lina', 420, 58, 'Moved abroad'],
    ['reem', 'Reem Halaseh', 'Sales agent', 'omar', 300, 140, 'Took an offer elsewhere'],
    ['yousef', 'Yousef Natsheh', 'IT support', 'hasan', 820, 365, 'Contract ended'],
  ]
  for (const [id, name, title, mgr, startedAgo, leftAgo, reason] of formerRows) {
    people.push({
      ...people[people.length - 1], id, name, title, manager_id: mgr, shift_id: 'a', email: `${id}@esmnt.test`,
      start_date: addDays(today, -startedAgo), payroll: null, owner: false,
      status: 'left', end_date: addDays(today, -leftAgo), left_reason: reason,
    } as typeof people[number])
  }
  /* the hired applicant, on the staff since three weeks ago */
  people.push({ ...people[6], id: 'anas', name: 'Anas Kurdi', title: 'Sales agent', manager_id: 'omar', shift_id: 'b',
    email: 'anas@example.com', start_date: addDays(today, -21), status: 'active', end_date: null, left_reason: '' } as typeof people[number])

  /* ---------------------------------------------------------------- leave and saturdays */
  const leave = [
    { person_id: 'dana', type: 'annual', from_date: addDays(today, -24), to_date: addDays(today, -22), days: 3, note: 'Family visit', status: 'approved' },
    { person_id: 'karim', type: 'sick', from_date: addDays(today, -9), to_date: addDays(today, -9), days: 1, note: 'Flu', status: 'approved' },
    { person_id: 'maya', type: 'annual', from_date: addDays(today, 6), to_date: addDays(today, 8), days: 3, note: 'Wedding', status: 'pending' },
    { person_id: 'huda', type: 'study', from_date: addDays(today, 3), to_date: addDays(today, 3), days: 1, note: 'Exam day', status: 'pending' },
    { person_id: 'ahmad', type: 'unpaid', from_date: addDays(today, -40), to_date: addDays(today, -38), days: 3, note: '', status: 'rejected' },
  ].map(l => ({
    id: crypto.randomUUID(), ...l, created_by: l.person_id,
    decided_by: l.status === 'pending' ? null : 'lina', created_at: at(addDays(l.from_date, -10), '12:00'),
    decided_at: l.status === 'pending' ? null : at(addDays(l.from_date, -8), '13:00'),
  }))
  const onLeave = (pid: string, day: string) =>
    leave.some(l => l.status === 'approved' && l.person_id === pid && day >= l.from_date && day <= l.to_date)

  const saturdays: Record<string, unknown>[] = []
  for (let back = 70; back > 0; back--) {
    const d = addDays(today, -back)
    if (dowOf(d) === 6 && back % 14 < 7) ['noor', 'salma', 'yazan'].forEach(pid => saturdays.push({ person_id: pid, day: d }))
  }
  const worksOn = (pid: string, d: string) =>
    ![5, 6].includes(dowOf(d)) || saturdays.some(s => s.person_id === pid && s.day === d)

  /* ---------------------------------------------------------------- time, breaks, deals */
  const clock_days: Record<string, unknown>[] = []
  const breaks: Record<string, unknown>[] = []
  const away: Record<string, unknown>[] = []
  const deals: Record<string, unknown>[] = []
  let ref = 24100

  for (let back = 75; back >= 0; back--) {
    const day = addDays(today, -back)
    for (const [pid, , , , sid, rate] of ON_FLOOR) {
      if (!worksOn(pid, day) || onLeave(pid, day) || (back > 0 && r() < 0.04)) continue
      const sh = shiftOf(sid)
      const start = toMin(sh.start_time)
      if (back === 0 && nowMin < start) continue                        // today's shift has not started yet
      const late = r() < 0.1 ? between(18, 40) : between(-8, 9)
      const clockIn = hhmm(start + late)
      const done = back > 0
      clock_days.push({
        person_id: pid, day, clock_in: clockIn, clock_out: done ? hhmm(toMin(sh.end_time) + between(-4, 12)) : null,
        manual_break: 75, updated_at: at(day, clockIn), updated_by: pid,
      })
      const used: [string, number][] = done
        ? [['rr', between(12, 16)], ['b1', between(13, 18)], ['b2', between(12, 16)], ['lunch', between(26, 34)]]
        : [['rr', between(10, 15)]]
      used.forEach(([kind, used_min]) => breaks.push({ person_id: pid, day, kind, used_min, running_since: null }))
      if (done && r() < 0.06) away.push({ person_id: pid, day, kind: pick(['training', 'meeting']), used_min: between(30, 90), running_since: null, set_by: 'lina' })

      // closes: about `rate` a day, capped at 10, fewer on today's half-done shift
      const n = Math.min(10, done ? nth(rate * (0.4 + r() * 1.2)) : nth(rate * 0.4))
      for (let k = 1; k <= n; k++) {
        let type = DEAL_MIX[DEAL_MIX.length - 1][0]
        for (let x = r(), acc = 0, i = 0; i < DEAL_MIX.length; i++) { acc += DEAL_MIX[i][1]; if (x < acc) { type = DEAL_MIX[i][0]; break } }
        const fishedFrom = type === 'Fish' ? pick(AGENTS.filter(a => a[0] !== pid && a[4] === sid))?.[0] ?? null : null
        if (type === 'Fish' && !fishedFrom) type = 'OB'
        const teammate = r() < 0.08 ? pick(AGENTS.filter(a => a[0] !== pid))[0] : null
        deals.push({
          id: crypto.randomUUID(), person_id: pid, day, nth: k, deal_ref: `QX-${ref++}`, client: pick(CLIENTS),
          title: pick(PRODUCTS), type, fished_from: type === 'Fish' ? fishedFrom : null, note: '',
          tags: teammate ? [teammate] : [], gif: '', created_at: at(day, hhmm(start + 60 + k * 50 + between(0, 40))),
        })
      }
    }
  }

  /* ---------------------------------------------------------------- the wheel: most earned spins used, a few left */
  const prizes = ['5 JOD', 'Extra 15 min break', '10 JOD', '25 JOD', '15 JOD', 'Lunch on the house', '20 JOD', '50 JOD']
  const spins: Record<string, unknown>[] = []
  for (const [pid] of AGENTS) {
    const earned = Math.floor(deals.filter(d => d.person_id === pid && (d.type === 'OB' || d.type === 'Fish')).length / 5)
    for (let i = 0; i < Math.max(0, earned - between(0, 2)); i++)
      spins.push({ id: crypto.randomUUID(), person_id: pid, prize: pick(prizes), created_at: at(addDays(today, -between(1, 60)), '22:00') })
  }

  /* ---------------------------------------------------------------- pay */
  const base_pay = STAFF.map(([id, , title]) => ({
    person_id: id,
    monthly_jod: title === 'CEO' || title === 'COO' ? 0 : title === 'Team lead' ? 850 : title === 'Sales agent' ? between(9, 12) * 50 : 750,
  }))
  const commission_filings = AGENTS.map(([pid], i) => {
    const count = deals.filter(d => d.person_id === pid && periodOf(d.day as string) === lastMonth).length
    const rate = DEAL_TIERS.find(t => count >= t.from && count <= t.to)?.rate ?? 0
    const status = i % 5 === 3 ? 'pending' : 'approved'
    return {
      id: crypto.randomUUID(), person_id: pid, period: lastMonth, deals: count, rate_usd: rate, amount_usd: count * rate,
      label: `${count} closes at $${rate}`, status, filed_by: 'lina', decided_by: status === 'approved' ? 'hasan' : null,
      created_at: at(addDays(`${thisMonth}-01`, 1), '11:00'), decided_at: status === 'approved' ? at(addDays(`${thisMonth}-01`, 2), '10:00') : null,
    }
  }).filter(f => f.deals > 0)

  /* ---------------------------------------------------------------- conduct */
  const warnings = [
    { person_id: 'zaid', day: addDays(today, -6), kind: 'written', level: 'الإنذار الأول', category: 'التواجد في غير الأماكن المخصصة للعمل', reason: 'Left the floor during a team call without telling the lead', issued_by: 'omar' },
    { person_id: 'sami', day: addDays(today, -19), kind: 'verbal', level: 'تنبيه خطي', category: 'الإخلال بمواعيد الدوام (الحضور والمغادرة)', reason: 'Late three days in one week', issued_by: 'lina' },
    { person_id: 'faris', day: addDays(today, -70), kind: 'written', level: 'الإنذار الأول', category: 'تعمد تخفيض الإنتاج أو جودته', reason: 'Logged a deal under the wrong client', issued_by: 'omar' },
  ].map(w => ({ id: crypto.randomUUID(), ...w, violation_day: addDays(w.day, -2), hearing_day: addDays(w.day, -1), clause: '', created_at: at(w.day, '19:30') }))

  /* ---------------------------------------------------------------- HR files: employee numbers and Arabic names */
  const AR: Record<string, [string, string]> = {
    hamzeh: ['حمزة محمود أحمد السعيد', 'الرئيس التنفيذي'], hasan: ['حسن علي محمد الخطيب', 'مدير العمليات'],
    lina: ['لينا سمير خليل حداد', 'قائد فريق'], omar: ['عمر يوسف حسن خليل', 'قائد فريق'], rania: ['رانيا فؤاد عيسى صالح', 'مسؤولة الموارد البشرية'],
    yazan: ['يزن خالد محمود عودة', 'وكيل مبيعات'], sami: ['سامي ماجد عمر حجازي', 'وكيل مبيعات'], zaid: ['زيد نايف سالم الرواشدة', 'وكيل مبيعات'],
    faris: ['فارس عادل محمد التميمي', 'وكيل مبيعات'], maya: ['مايا جورج حنا شامي', 'وكيلة مبيعات'],
  }
  const hr_files = Object.entries(AR).map(([pid, [name_ar, title_ar]], i) => {
    const start = addDays(today, -(40 + i * 23))
    return {
      person_id: pid, employee_no: `L-${String(i + 1).padStart(4, '0')}`, name_ar, title_ar, department: i < 5 ? 'الإدارة' : 'المبيعات',
      id_number: `99${between(10000000, 99999999)}`, nationality: 'أردني', address: 'عمّان', contract_start: start,
      contract_end: pid === 'sami' ? addDays(today, 20) : addDays(start, 364), probation_end: addDays(start, 89), rest_day: 'الجمعة', id_doc_path: null, updated_at: new Date().toISOString(),
    }
  })
  const suspensions = [
    { id: crypto.randomUUID(), person_id: 'faris', from_date: addDays(today, -66), to_date: addDays(today, -65), reason: 'Second written warning in a month', imposed_by: 'hasan', created_at: at(addDays(today, -67), '18:00') },
  ]

  /* ---------------------------------------------------------------- learning */
  const courses = [
    { id: 'c-welcome', name: 'Welcome to the floor', detail: 'Shifts, breaks, clocking in and how pay works', minutes: 45, kind: 'core', mandatory: true, quiz: 'welcome' },
    { id: 'c-compliance', name: 'Call recording and consent', detail: 'What to say before a call is recorded', minutes: 30, kind: 'compliance', mandatory: true, quiz: null },
    { id: 'c-products', name: 'Know the plans', detail: 'Starter, Business and Premium side by side', minutes: 60, kind: 'product', mandatory: false, quiz: null },
    { id: 'c-objections', name: 'Handling objections', detail: 'Price, timing and "send me an email"', minutes: 90, kind: 'skills', mandatory: false, quiz: null },
  ].map(c => ({ ...c, body: '', created_by: 'rania', created_at: at(addDays(today, -80), '10:00') }))
  const course_assignments: Record<string, unknown>[] = []
  for (const [pid] of ON_FLOOR) {
    for (const c of courses) {
      if (c.id === 'c-objections' && r() < 0.5) continue
      if (c.id === 'c-products' && r() < 0.3) continue
      const roll = r()
      const status = c.id === 'c-welcome' ? (roll < 0.85 ? 'done' : 'started') : roll < 0.4 ? 'done' : roll < 0.7 ? 'started' : 'assigned'
      course_assignments.push({
        id: crypto.randomUUID(), person_id: pid, course_id: c.id, due: addDays(today, between(-10, 25)), status, assigned_by: 'rania',
        created_at: at(addDays(today, -between(20, 60)), '10:00'), done_at: status === 'done' ? at(addDays(today, -between(1, 19)), '15:00') : null,
      })
    }
  }

  /* ---------------------------------------------------------------- notices */
  const announcements = [
    { title: 'Independence Day', body: 'The office is closed. Enjoy the long weekend.', tag: 'holiday', pinned: false, holiday_from: addDays(today, 18), holiday_to: addDays(today, 19), posted_by: 'rania' },
    { title: 'New break rules from next month', body: 'No breaks in the first or last two hours of a shift, except the RR.', tag: 'policy', pinned: true, holiday_from: null, holiday_to: null, posted_by: 'hasan' },
    { title: 'Team dinner on Thursday', body: 'Shift A and B together after close. Dinner is on us.', tag: 'event', pinned: false, holiday_from: null, holiday_to: null, posted_by: 'hamzeh' },
    { title: 'Phones down on the dialler update', body: 'The dialler restarts at 22:00 tonight. Expect five minutes without calls.', tag: 'urgent', pinned: false, holiday_from: null, holiday_to: null, posted_by: 'tariq' },
    { title: 'Welcome Basel', body: 'Basel joins Shift C this week. Say hello.', tag: 'info', pinned: false, holiday_from: null, holiday_to: null, posted_by: 'omar' },
  ].map((a, i) => ({ id: crypto.randomUUID(), ...a, created_at: at(addDays(today, -i * 3 - 1), '14:00') }))

  const notifications = [
    { kind: 'pay', title: 'Commission filing waiting for you', body: 'Lina filed last month for her team.', goto: '/books/approvals', read: false },
    { kind: 'leave', title: 'Maya asked for annual leave', body: '3 days, next week', goto: '/hr/leave', read: false },
    { kind: 'leave', title: 'Huda asked for a study day', body: '1 day', goto: '/hr/leave', read: false },
    { kind: 'ticket', title: 'New high-priority ticket', body: 'Headset not working - Desk 14', goto: '/it/tickets', read: true },
    { kind: 'close', title: 'Noor hit 10 closes today', body: 'A record day on Shift A.', goto: '/ops/plus', read: true },
    { kind: 'conduct', title: 'Written warning recorded', body: 'Zaid - left the floor during a team call', goto: '/hr/conduct', read: true },
  ].map((n, i) => ({ id: crypto.randomUUID(), recipient: DEMO_PERSON, ...n, created_at: new Date(Date.now() - (i * 7 + 1) * 3_600_000).toISOString() }))

  /* ---------------------------------------------------------------- the floor */
  const seated = [...ON_FLOOR.map(s => s[0])]
  const desks: Record<string, unknown>[] = []
  for (let n = 1; n <= 50; n++) {
    if (n === 28) continue
    const row = Math.floor((n - 1) / 5), col = (n - 1) % 5
    desks.push({ id: `desk-${pad(n)}`, name: `Desk ${pad(n)}`, x: DESK_X[col], y: n === 23 ? 54.3 : DESK_Y[row], profile: 'agent', agent_id: seated[n - 1] ?? null, note: '' })
  }
  desks.push(
    { id: 'reception', name: 'Reception', x: 41.8, y: 63.0, profile: 'reception', agent_id: null, note: '' },
    { id: 'hamzeh-s-office', name: "Hamzeh's office", x: 29.0, y: 36.5, profile: 'office', agent_id: 'hamzeh', note: '' },
    { id: 'hasan-s-office', name: "Hasan's office", x: 81.0, y: 43.5, profile: 'office', agent_id: 'hasan', note: '' },
  )
  const desk_items = desks.flatMap(d => {
    const keys = d.profile === 'agent' ? ITEMS : d.profile === 'office' ? OFFICE_ITEMS : OFFICE_ITEMS.filter(k => k !== 'Headset')
    return keys.map(item => {
      const x = r()
      const status = !d.agent_id ? (x < 0.3 ? 'ok' : 'new') : x < 0.04 ? 'bad' : x < 0.07 ? 'miss' : 'ok'
      return { desk_id: d.id, item, status, serial: item === 'PC' && d.agent_id ? `SN-${between(100000, 999999)}` : '' }
    })
  })

  const tickets = [
    { created_by: 'karim', desk_id: 'desk-14', subject: 'Headset not working', body: 'No sound on the left side since this morning.', priority: 'high', status: 'open', ago: 0.2 },
    { created_by: 'maya', desk_id: 'desk-08', subject: 'Second screen flickers', body: '', priority: 'normal', status: 'working', ago: 1 },
    { created_by: 'leen', desk_id: 'desk-12', subject: 'Keyboard missing keys', body: 'The E and R keys stick.', priority: 'normal', status: 'open', ago: 2 },
    { created_by: 'basel', desk_id: 'desk-19', subject: 'Cannot log into the dialler', body: 'Password reset needed.', priority: 'high', status: 'done', ago: 4 },
    { created_by: 'noor', desk_id: 'desk-10', subject: 'Chair is broken', body: '', priority: 'normal', status: 'done', ago: 9 },
  ].map(({ ago, ...t }) => {
    const when = new Date(Date.now() - ago * 864e5).toISOString()
    return { id: crypto.randomUUID(), ...t, created_at: when, updated_at: when }
  })

  /* ---------------------------------------------------------------- the books */
  const fin_lines: Record<string, unknown>[] = []
  for (let m = 3; m >= 0; m--) {
    const t = fromYmd(today)
    const month = periodOf(ymd(new Date(t.getFullYear(), t.getMonth() - m, 1)))
    const day = (d: number) => `${month}-${pad(d)}`
    const upTo = m === 0 ? +today.slice(8, 10) : 28
    const add = (d: number, kind: string, category: string, vendor: string, amount_jod: number, note = '') => {
      if (d <= upTo) fin_lines.push({ id: crypto.randomUUID(), day: day(d), kind, category, vendor, note, amount_jod, created_by: 'hasan', created_at: at(day(d), '12:00') })
    }
    for (const d of [3, 10, 17, 24]) add(d, 'income', 'Client payments', pick(CLIENTS), between(28, 64) * 100)
    add(1, 'expense', 'Rent', 'Abdali Towers', 3200)
    add(5, 'expense', 'Internet and phones', 'Orange Business', between(42, 48) * 10)
    add(7, 'expense', 'Utilities', 'JEPCO', between(28, 39) * 10)
    add(12, 'expense', 'Software', 'Dialler licence', 640)
    add(15, 'expense', 'Marketing', 'Meta ads', between(8, 15) * 100)
    add(20, 'expense', 'Office supplies', 'Carrefour Business', between(6, 18) * 10)
  }
  const dividends = [{ period: periodOf(addDays(lastMonthDay, -31)), declared_jod: 6000 }]
  const bank_withdrawals = [
    { id: crypto.randomUUID(), day: addDays(today, -35), amount_jod: 2500, note: 'Petty cash for the month', created_by: 'hasan', created_at: at(addDays(today, -35), '11:00') },
    { id: crypto.randomUUID(), day: addDays(today, -6), amount_jod: 1200, note: 'Team dinner and prizes', created_by: 'hamzeh', created_at: at(addDays(today, -6), '11:00') },
  ]

  /* ---------------------------------------------------------------- recruitment */
  const interview_questions = ([
    ['Walk me through your last role. What did a normal day look like?', null],
    ['Why do you want to work here, and why now?', null],
    ['Tell me about a time you had to win someone over who said no at first.', 'Sales agent'],
    ['Sell me this pen. Take two minutes.', 'Sales agent'],
    ['How do you handle a day where nothing closes?', 'Sales agent'],
    ['Our shifts run 16:00 to 01:00 with set breaks. How does that fit your life?', null],
    ['What would your last manager say you need to work on?', null],
    ['Do you have any questions for us?', null],
  ] as [string, string | null][]).map(([text, position], i) => ({
    id: crypto.randomUUID(), text, position, sort: i + 1, active: true, created_by: 'rania', created_at: at(addDays(today, -60), '10:00'),
  }))
  /* name, Arabic name, role, stage, status, where from, rating, gender, nationality, birth year, referred by */
  type Cand = [string, string, string, string, string, string, number | null, string, string, number, string | null]
  const CANDIDATES: Cand[] = [
    ['Rami Saleh', 'رامي صالح', 'Sales agent', 'new', 'New applicant', 'LinkedIn', null, 'Male', 'Jordanian', 1999, null],
    ['Tala Nimri', 'تالا النمري', 'Sales agent', 'new', 'Needs first interview', 'Referred by an employee', null, 'Female', 'Jordanian', 2004, 'noor'],
    ['Khaled Amro', 'خالد عمرو', 'Sales agent', 'new', 'New applicant', 'Walk-in', null, 'Male', 'Jordanian', 2009, null],
    ['Jana Haddadin', 'جنى حدادين', 'Team lead', 'recruiter_review', 'First interview booked', 'LinkedIn', 3, 'Female', 'Jordanian', 1994, null],
    ['Mohammad Qudah', 'محمد القضاة', 'Sales agent', 'recruiter_review', 'Needs second interview', 'Job board', 3, 'Male', 'Syrian', 1997, null],
    ['Lara Shawabkeh', 'لارا الشوابكة', 'Sales agent', 'mgmt_review', 'Waiting on management', 'Referred by an employee', 4, 'Female', 'Jordanian', 2001, 'yazan'],
    ['Osama Fakhoury', 'أسامة فاخوري', 'Sales agent', 'mgmt_review', 'Panel interview', 'LinkedIn', 3, 'Male', 'Jordanian', 1996, null],
    ['Rand Majali', 'رند المجالي', 'IT support', 'recruiter_review', 'First interview booked', 'Job board', 4, 'Female', 'Jordanian', 2000, null],
    ['Hiba Zayed', 'هبة زايد', 'Sales agent', 'onboarding', 'Documents pending', 'Referred by an employee', 5, 'Female', 'Jordanian', 1998, 'lina'],
    ['Anas Kurdi', 'أنس الكردي', 'Sales agent', 'employed', 'Hired', 'Walk-in', 4, 'Male', 'Jordanian', 1995, null],
    ['Dina Batayneh', 'دينا البطاينة', 'Sales agent', 'rejected', 'Rejected', 'Job board', 2, 'Female', 'Jordanian', 1993, null],
    ['Fadi Momani', 'فادي المومني', 'Team lead', 'rejected', 'Withdrew', 'LinkedIn', 2, 'Male', 'Jordanian', 1990, null],
    /* Tala again, months ago: same phone and national ID, an older email. The Dupes tab finds her. */
    ['Tala R. Nimri', 'تالا النمري', 'Sales agent', 'rejected', 'No show', 'Job board', null, 'Female', 'Jordanian', 2004, null],
  ]
  const telOf = new Map<string, string>(), nidOf = new Map<string, string>()
  const applications = CANDIDATES.map(([name, name_ar, position, stage, status, source, rating, gender, nationality, born, referred], i) => {
    const first = name.split(' ')[0].toLowerCase()
    const again = name === 'Tala R. Nimri'
    const when = at(addDays(today, again ? -120 : -(2 + i * 3)), '11:00')
    const phone = again ? telOf.get('tala')! : `+962 7${between(7, 9)} ${between(100, 999)} ${between(1000, 9999)}`
    const nid = again ? nidOf.get('tala')! : `${born > 2000 ? 200 : 199}${between(1000000, 9999999)}`
    telOf.set(first, phone); nidOf.set(first, nid)
    return {
      id: crypto.randomUUID(), name, email: again ? 'tala.nimri@example.com' : `${first}@example.com`, phone,
      position, source, stage, status, rating, notes: '',
      created_by: 'rania', created_at: when, updated_at: when, person_id: name === 'Anas Kurdi' ? 'anas' : null,
      name_ar, national_id: nid, gender, nationality, citizenship: nationality === 'Jordanian' ? 'Jordan' : 'Syria',
      religion: '', marital_status: i % 3 ? 'Single' : 'Married', dob: `${born}-${pad(between(1, 12))}-${pad(between(1, 28))}`,
      country: 'Jordan', address: `${['Khalda', 'Tla Al Ali', 'Sweifieh', 'Jubeiha', 'Marka'][i % 5]}, Amman`,
      linkedin: source === 'LinkedIn' ? `linkedin.com/in/${first}-${between(100, 999)}` : '',
      referred_by: referred, first_time: !again && name !== 'Tala Nimri', worked_before: false, worked_period: '', has_license: i % 2 === 0,
      graduate: i % 4 !== 2, university: i % 4 !== 2 ? ['University of Jordan', 'PSUT', 'German Jordanian University'][i % 3] : '',
      major: i % 4 !== 2 ? ['Business Administration', 'English Literature', 'Computer Science', 'Marketing'][i % 4] : '',
      shift_id: stage === 'onboarding' || stage === 'employed' ? 'a' : null, start_date: stage === 'onboarding' ? addDays(today, 7) : null,
      photo_path: null, resume_path: null, resume_name: null, recording_path: null, recording_name: null, recording_type: null, recording_size: null,
      extra: name === 'Khaled Amro' ? { age: 'Turns 18 next year. Hold until then, or ask about a guardian letter.' } : {},
    }
  })

  /* each file's history: the stage changes that got it where it is, and a few notes */
  const ORDER = ['new', 'recruiter_review', 'mgmt_review', 'onboarding', 'employed']
  const application_events: Record<string, unknown>[] = []
  for (const app of applications) {
    const born = new Date(app.created_at).getTime()
    const ev = (hoursIn: number, row: Record<string, unknown>) => application_events.push({
      id: crypto.randomUUID(), application_id: app.id, from_stage: null, to_stage: null, status: '', text: '', created_by: 'rania',
      ...row, created_at: new Date(Math.min(Date.now() - 36e5, born + hoursIn * 36e5)).toISOString(),
    })
    ev(0, { kind: 'system', text: `Application received for ${app.position}`, created_by: null })
    const reach = app.stage === 'rejected' ? ((app.rating ?? 0) >= 2 ? 2 : 1) : ORDER.indexOf(app.stage) + 1
    for (let s = 1; s < reach; s++) {
      ev(s * 30, { kind: 'stage', from_stage: ORDER[s - 1], to_stage: ORDER[s], status: s === reach - 1 && app.stage !== 'rejected' ? app.status : '',
        text: s === 1 ? 'Recording is clear, good English. Booked for a first interview.' : s === 3 ? 'All documents are in order; no adjustments needed.' : '' })
    }
    if (app.stage === 'rejected')
      ev(reach * 30, { kind: 'stage', from_stage: ORDER[reach - 1], to_stage: 'rejected', status: app.status,
        text: app.status === 'Withdrew' ? 'Took another offer.' : app.status === 'No show' ? 'Did not come to the first interview.' : 'Not a fit for the shift hours.' })
    if (app.rating && app.rating >= 4) ev(40, { kind: 'note', text: 'Strong on the phone. Worth fast-tracking.', created_by: 'lina' })
    if (app.stage === 'onboarding') ev(100, { kind: 'system', text: 'Serial number added' })
  }

  const interviews: Record<string, unknown>[] = []
  const interview_answers: Record<string, unknown>[] = []
  const SCORED: [string, string | null, string, Record<string, number>][] = [
    ['Lara Shawabkeh', 'yes', 'Confident on the phone, closed the pen exercise in under two minutes. Can start on Shift A.', { comprehension: 5, fluency: 4, accent: 4, character: 5, employment_need: 3 }],
    ['Hiba Zayed', 'yes', 'Strong references from Lina. Asked good questions about commission tiers.', { comprehension: 4, fluency: 5, accent: 4, character: 4, employment_need: 4 }],
    ['Jana Haddadin', null, '', {}],
  ]
  for (const [who, verdict, summary, ratings] of SCORED) {
    const app = applications.find(a => a.name === who)!
    const id = crypto.randomUUID()
    const scored = Object.keys(ratings).length > 0
    interviews.push({ id, application_id: app.id, held_on: scored ? addDays(today, -between(2, 6)) : addDays(today, 1), interviewer: 'lina', recording_path: null,
      recording_name: null, recording_type: null, recording_size: null, summary, verdict, created_at: at(addDays(today, -3), '15:00'),
      kind: 'first', starts_at: '17:45', ends_at: '17:55', mode: 'individual', outcome: scored ? 'Passed' : '', ratings,
      form: scored ? { job_hopping: 'No', demeanor: 'Excellent', start_now: 'Yes', worked_affiliate: 'No', report_hr: 'Yes', crime: 'No', us_call_center: 'No',
        other_nationality: 'No', leave_country: 'No', intro: summary, why_hire: 'Two years in retail sales and fluent English.' } : {} })
    if (scored) for (const q of interview_questions.filter(q => !q.position || q.position === app.position))
      interview_answers.push({ interview_id: id, question_id: q.id, score: between(3, 5), note: '' })
  }

  /* ---------------------------------------------------------------- change logs (made up) */
  const changelogs = [
    { id: 'system', name: 'System', url: '', sort: 1 },
    { id: 'website-1', name: 'Website 1', url: '', sort: 2 },
    { id: 'website-2', name: 'Website 2', url: '', sort: 3 },
  ]
  const CHANGES: [string, number, string, string, string, string, string][] = [
    ['system', 1, '2.4.0', 'new', 'Recruitment in HR', 'Applications move through a pipeline, interviews can be recorded and played back, and each question gets a score.', 'tariq'],
    ['system', 3, '2.3.2', 'fixed', 'Floor plan shrank after page change', 'The plan now keeps its full size when you arrive from another page.', 'tariq'],
    ['system', 9, '2.3.0', 'improved', 'Faster clock in', 'Clocking in and out shows straight away instead of waiting for the server.', 'tariq'],
    ['system', 24, '2.2.0', 'security', 'Recordings are private', 'Interview recordings are only reachable through links that expire after an hour.', 'tariq'],
    ['system', 47, '2.1.0', 'removed', 'Old sign-in page', 'The first version of the sign-in screen is gone; everyone uses the new one.', 'tariq'],
    ['website-1', 2, '1.8.1', 'fixed', 'Contact form on phones', 'The send button no longer hides behind the keyboard on small screens.', 'tariq'],
    ['website-1', 6, '1.8.0', 'new', 'Pricing page', 'Starter, Business and Premium side by side, with a monthly or yearly switch.', 'tariq'],
    ['website-1', 20, '1.7.3', 'improved', 'Images load faster', 'Photos are now served in a lighter format and load as you scroll.', 'tariq'],
    ['website-2', 4, '0.9.2', 'fixed', 'Broken link in the footer', 'The privacy policy link pointed at an old address.', 'tariq'],
    ['website-2', 15, '0.9.0', 'new', 'Arabic version', 'Every page now has an Arabic version, right to left.', 'tariq'],
    ['website-2', 33, '0.8.4', 'security', 'Updated the hosting certificate', 'Renewed ahead of expiry; nothing changes for visitors.', 'tariq'],
  ]
  const changelog_entries = CHANGES.map(([log_id, ago, version, kind, title, body, author]) => ({
    id: crypto.randomUUID(), log_id, day: addDays(today, -ago), version, kind, title, body, author, created_at: at(addDays(today, -ago), '12:00'),
  }))

  /* ---------------------------------------------------------------- roles (as the migration seeds them) */
  const AGENT_PAGES = ['/ops/today', '/ops/occupancy', '/ops/plus', '/ops/commission', '/ops/wheel', '/ops/announcements',
    '/hr/directory', '/hr/conduct', '/hr/learning', '/hr/timesheet', '/hr/leave', '/books/owed', '/books/docs',
    '/it/floor-plan', '/it/tickets', '/it/changelog', '/admin/appearance']
  const roles = [
    { id: 'agent', name: 'Agent', description: 'Sales agents on the floor: their own day, deals, pay and leave.', pages: AGENT_PAGES, powers: [], sort: 1 },
    { id: 'team-lead', name: 'Team lead', description: 'Runs a team on the floor: approves leave and commission, sets Training and Meeting.',
      pages: [...AGENT_PAGES, '/books/payroll', '/books/approvals'], powers: ['full', 'supervise', 'announce'], sort: 2 },
    { id: 'hr', name: 'HR', description: 'People, conduct, leave, learning and recruitment.',
      pages: ['/ops/today', '/ops/announcements', '/hr/directory', '/hr/conduct', '/hr/learning', '/hr/timesheet', '/hr/leave', '/hr/recruitment', '/hr/people', '/books/docs', '/it/changelog', '/admin/appearance'],
      powers: ['full', 'announce'], sort: 3 },
    { id: 'payroll', name: 'Payroll', description: 'Pay, commission and the books.',
      pages: ['/ops/today', '/ops/commission', '/hr/directory', '/hr/timesheet', '/hr/leave', '/books/owed', '/books/pnl', '/books/money-out', '/books/payroll', '/books/approvals', '/books/docs', '/it/changelog', '/admin/appearance'],
      powers: ['full', 'payroll'], sort: 4 },
    { id: 'it', name: 'IT', description: 'The floor plan, kit, tickets and change logs.',
      pages: ['/ops/today', '/ops/announcements', '/hr/directory', '/it/floor-plan', '/it/tickets', '/it/changelog', '/admin/appearance', '/admin/apps'],
      powers: ['full'], sort: 5 },
    { id: 'owner', name: 'Owner', description: 'Everything, including users and roles.', pages: [], powers: ['full', 'supervise', 'payroll', 'users', 'announce', 'books', 'products', 'product_admin', 'billing'], sort: 6 },
    { id: 'product-manager', name: 'Product manager', description: 'Runs ESMNT products: users, flags, releases and support. No billing.',
      pages: ['/ops/today', '/ops/announcements', '/hr/directory', '/admin/appearance', '/products/portfolio', '/products/customers', '/products/users', '/products/flags', '/products/support', '/products/releases', '/products/audit'],
      powers: ['products', 'product_admin'], sort: 7 },
    { id: 'support', name: 'Support', description: 'Answers customer tickets across every product.',
      pages: ['/ops/today', '/ops/announcements', '/hr/directory', '/admin/appearance', '/products/portfolio', '/products/customers', '/products/users', '/products/support', '/products/releases'],
      powers: ['products'], sort: 8 },
  ]
  for (const role of roles) {
    if (['agent', 'team-lead'].includes(role.id)) role.pages = [...role.pages, '/sales/pipeline', '/sales/intake', '/sales/followups']
    if (role.pages && !role.pages.includes('/games/chess')) role.pages = [...role.pages, ...GAMES]
    if (role.pages && !role.pages.includes('/comms/chat')) role.pages = [...role.pages, '/comms/global', '/comms/chat', '/comms/requests', ...(role.pages.includes('/ops/announcements') ? [] : ['/ops/announcements'])]
    if (role.id === 'team-lead') role.pages = [...role.pages, '/sales/stages', '/sales/builder', '/sales/settings']
  }

  /* ---------------------------------------------------------------- sales pipeline (made up) */
  const sales_pipelines = [
    { id: 'new-business', name: 'New business', color: '#2F6BFF', sort: 1, active: true, visibility: 'everyone', viewers: [] as string[] },
    { id: 'renewals', name: 'Renewals', color: '#B197FC', sort: 2, active: true, visibility: 'everyone', viewers: [] as string[] },
  ]
  const STAGE_SHAPE: Record<string, [string, string, string | null, string[]][]> = {
    'new-business': [
      ['New lead', '#8B8F99', null, ['New', 'Attempted']], ['Contacted', '#6AA2FF', null, ['Talking', 'Call back']],
      ['Qualified', '#E3AA45', null, ['Needs proposal', 'Proposal sent']], ['Won', '#4CC38A', 'won', ['Paid', 'Onboarded']],
      ['Lost', '#F07167', 'lost', ['Not interested', 'No budget', 'Unreachable']],
    ],
    renewals: [
      ['Due', '#8B8F99', null, ['Reminder sent', 'No reply']], ['In talks', '#6AA2FF', null, ['Negotiating', 'Waiting on them']],
      ['Renewed', '#4CC38A', 'won', ['Same plan', 'Upgraded']], ['Churned', '#F07167', 'lost', ['Price', 'Moved provider']],
    ],
  }
  type Row = Record<string, unknown>
  const sales_stages: Row[] = [], sales_statuses: Row[] = []
  for (const [pid, shape] of Object.entries(STAGE_SHAPE)) shape.forEach(([name, color, outcome, sts], i) => {
    const sid = crypto.randomUUID()
    sales_stages.push({ id: sid, pipeline_id: pid, name, color, sort: i + 1, active: true, outcome })
    sts.forEach((n, j) => sales_statuses.push({ id: crypto.randomUUID(), stage_id: sid, name: n, sort: j + 1, active: true }))
  })
  const INDUSTRIES = ['Retail', 'Healthcare', 'Hospitality', 'Tech', 'Education', 'Logistics']
  const sales_fields = [
    { id: 'industry', pipeline_id: null, label: 'Industry', type: 'select', options: INDUSTRIES, sort: 1, active: true },
    { id: 'seats', pipeline_id: null, label: 'Seats', type: 'number', options: [] as string[], sort: 2, active: true },
    { id: 'decision_date', pipeline_id: 'new-business', label: 'Decision date', type: 'date', options: [] as string[], sort: 3, active: true },
  ]
  const FIRST = ['Omar', 'Lina', 'Sami', 'Rana', 'Fadi', 'Hala', 'Zaid', 'Noor', 'Tamer', 'Dima', 'Karim', 'Reem', 'Bilal', 'Maya', 'Yousef', 'Aseel']
  const LAST = ['Saleh', 'Haddad', 'Nasser', 'Khoury', 'Odeh', 'Shami', 'Zoubi', 'Barakat', 'Hijazi', 'Qasem', 'Tamimi', 'Ajlouni']
  const SOURCES = ['Website form', 'Referral', 'Cold call', 'LinkedIn', 'Trade show', 'Inbound call']
  const CALLS = ['Spoke for 10 minutes, interested in the Business plan.', 'No answer, left a voicemail.', 'Asked us to send pricing by email.', 'Wants to see a demo next week.']
  const NOTES = ['Follow up on pricing', 'Check they got the proposal', 'Book the demo', 'Confirm decision date', '']
  const sales_records: Row[] = [], sales_activity: Row[] = [], sales_followups: Row[] = []
  const owners = ['yazan', 'dana', 'karim', 'noor', 'leen', 'maya', 'salma', 'huda', 'hasan']
  for (const [pid, n] of [['new-business', 38], ['renewals', 14]] as const) {
    const st = sales_stages.filter(s => s.pipeline_id === pid)
    for (let i = 0; i < n; i++) {
      const stage = st[Math.min(st.length - 1, Math.floor(r() ** 1.4 * st.length))]
      const sts = sales_statuses.filter(s => s.stage_id === stage.id)
      const id = crypto.randomUUID(), owner = pick(owners), ago = between(1, 70)
      const name = `${pick(FIRST)} ${pick(LAST)}`
      sales_records.push({
        id, pipeline_id: pid, stage_id: stage.id, status_id: pick(sts).id, name, company: pick(CLIENTS),
        phone: `+962 7${between(7, 9)} ${between(100, 999)} ${between(1000, 9999)}`,
        email: `${name.split(' ')[0].toLowerCase()}@${pick(['mail.jo', 'example.com', 'corp.jo'])}`,
        source: pick(SOURCES), value: between(4, 120) * 100, owner, archived: stage.outcome === 'lost' && r() < 0.3,
        custom: { industry: pick(INDUSTRIES), seats: between(2, 60), ...(pid === 'new-business' && r() < 0.6 ? { decision_date: addDays(today, between(-10, 40)) } : {}) },
        created_by: owner, created_at: at(addDays(today, -ago), '11:00'), updated_at: at(addDays(today, -between(0, Math.min(ago, 10))), '15:00'),
      })
      sales_activity.push({ id: crypto.randomUUID(), record_id: id, kind: 'created', body: `Added in ${st[0].name}`, by_person: owner, at: at(addDays(today, -ago), '11:00') })
      if (r() < 0.7) sales_activity.push({ id: crypto.randomUUID(), record_id: id, kind: 'call', body: pick(CALLS), by_person: owner, at: at(addDays(today, -Math.max(0, ago - 2)), '14:00') })
      if (stage !== st[0]) sales_activity.push({ id: crypto.randomUUID(), record_id: id, kind: 'stage', body: `${st[0].name} → ${stage.name}`, by_person: owner, at: at(addDays(today, -Math.max(0, ago - 4)), '16:00') })
      if (!stage.outcome && r() < 0.55) {
        const due = new Date(); due.setDate(due.getDate() + between(-3, 12)); due.setHours(between(10, 18), r() < 0.5 ? 0 : 30, 0, 0)
        sales_followups.push({ id: crypto.randomUUID(), record_id: id, due_at: due.toISOString(), kind: pick(['call', 'call', 'meeting', 'task']), note: pick(NOTES),
          assignee: i % 6 === 0 ? DEMO_PERSON : owner, done: false, done_at: null, created_by: owner, created_at: at(addDays(today, -2), '12:00') })
      }
    }
  }
  const nb = (name: string) => sales_stages.find(s => s.pipeline_id === 'new-business' && s.name === name)!.id as string
  const callBack = sales_statuses.find(s => s.stage_id === nb('Contacted') && s.name === 'Call back')!.id as string
  const sales_views = [
    { id: crypto.randomUUID(), pipeline_id: 'new-business', name: 'Hot deals', match: 'all', conditions: [{ field: 'stage', op: 'is', value: nb('Qualified') }, { field: 'value', op: 'gt', value: '3000' }], columns: ['stage', 'owner', 'value', 'followup', 'custom.decision_date'], shared: true, sort: 1, created_by: 'hasan', created_at: at(addDays(today, -20), '10:00') },
    { id: crypto.randomUUID(), pipeline_id: 'new-business', name: 'My records', match: 'all', conditions: [{ field: 'owner', op: 'is', value: '@me' }], columns: ['stage', 'value', 'followup', 'source'], shared: true, sort: 2, created_by: 'hasan', created_at: at(addDays(today, -20), '10:00') },
    { id: crypto.randomUUID(), pipeline_id: 'new-business', name: 'Call backs', match: 'any', conditions: [{ field: 'status', op: 'is', value: callBack }], columns: ['owner', 'phone', 'followup'], shared: true, sort: 3, created_by: 'lina', created_at: at(addDays(today, -12), '10:00') },
  ]


  /* each product's own pipeline, the ESMNT one, and the product teams */
  const ps = productSales(['hasan', 'hamzeh', 'tariq', 'lina', 'yazan', 'dana', 'karim', 'noor'], DEMO_PERSON)
  sales_pipelines.push(...(ps.sales_pipelines as typeof sales_pipelines)); sales_stages.push(...ps.sales_stages); sales_statuses.push(...ps.sales_statuses)
  sales_records.push(...ps.sales_records); sales_activity.push(...ps.sales_activity)

  /* ---- communication: the company chat, team chats, a few direct chats, and requests ---- */
  const chat_groups: Row[] = [], chat_messages: Row[] = [], chat_reads: Row[] = [], requests: Row[] = [], request_replies: Row[] = []
  const say = (channel: string, author: string, body: string, daysAgo: number, time: string) =>
    chat_messages.push({ id: crypto.randomUUID(), channel, author, body, created_at: at(addDays(today, -daysAgo), time), edited_at: null, deleted: false })
  const dm = (a: string, b: string) => `dm:${[a, b].sort().join(':')}`
  say('global', 'hamzeh', 'Welcome to Global, everyone. Company news stays in Announcements; this is for everything else.', 3, '16:05')
  say('global', 'rania', 'Reminder: health insurance cards are ready at reception.', 2, '17:20')
  say('global', 'noor', 'Who has a spare phone charger? USB-C', 1, '18:42')
  say('global', 'tariq', 'There is a box of them in the IT cupboard, help yourself.', 1, '18:47')
  say('global', 'maya', 'Pizza in the kitchen for Shift B, thank you Omar!', 1, '21:10')
  say('global', 'hasan', 'Big week: 140 closes across the floor. Well done all.', 0, '15:55')
  say('global', 'lina', 'Shift A, team huddle at 16:15 by the board.', 0, '16:02')
  say('global', 'yazan', 'On my way 👍', 0, '16:04')
  say('team:lina', 'lina', 'Morning team. Focus today is renewals - the list is in the pipeline under Call backs.', 0, '16:16')
  say('team:lina', 'dana', 'Got it. I will take the first ten.', 0, '16:18')
  say('team:lina', 'karim', 'My headset is still crackling, raised it with IT.', 0, '16:25')
  say('team:lina', 'noor', 'Just closed Petra Logistics, Premium plan!', 0, '17:40')
  say('team:lina', 'lina', 'Brilliant, Noor. That is 3 today.', 0, '17:42')
  say('team:omar', 'omar', 'Shift B: breaks staggered tonight, check the board before you go.', 0, '18:05')
  say('team:omar', 'salma', 'Can I swap my second break with Huda?', 0, '18:30')
  say('team:omar', 'omar', 'Yes, fine.', 0, '18:31')
  say('team:hasan', 'hasan', 'Leads: numbers for the month are on the P&L page. Let us talk Thursday.', 1, '15:30')
  say('team:hasan', 'lina', 'Thursday works. I will bring the renewal pipeline.', 1, '15:41')
  say('team:hasan', 'tariq', 'Two new desks set up at the back, ready for the new starters.', 0, '14:50')
  say(dm('hasan', 'lina'), 'lina', 'Do you have five minutes after the huddle?', 0, '16:20')
  say(dm('hasan', 'lina'), 'hasan', 'Sure, come by my office.', 0, '16:22')
  say(dm('hasan', 'rania'), 'rania', 'The contracts for the two new starters are ready to sign.', 1, '13:10')
  say(dm('hasan', 'rania'), 'hasan', 'Thanks, I will sign them tomorrow morning.', 1, '13:30')
  say(dm('hasan', 'omar'), 'omar', 'Faris asked for a shift change to A. OK with you?', 0, '19:05')
  const rota = crypto.randomUUID(), social = crypto.randomUUID()
  chat_groups.push({ id: rota, name: 'Weekend rota', members: ['hasan', 'lina', 'omar', 'rania'], created_by: 'hasan', created_at: at(addDays(today, -6), '12:00') })
  chat_groups.push({ id: social, name: 'Friday lunch', members: ['noor', 'dana', 'leen', 'maya', 'hasan'], created_by: 'noor', created_at: at(addDays(today, -3), '12:00') })
  say(`group:${rota}`, 'lina', 'I can cover Saturday morning this week.', 1, '14:10')
  say(`group:${rota}`, 'omar', 'I will take Sunday then.', 1, '14:22')
  say(`group:${social}`, 'noor', 'Mansaf or shawarma on Friday? 🍽', 0, '13:30')
  say(`group:${social}`, 'maya', 'Shawarma, always.', 0, '13:34')
  /* Hasan has read up to yesterday: today's messages show as unread */
  for (const ch of ['global', 'team:hasan', dm('hasan', 'lina'), dm('hasan', 'rania'), 'team:lina', 'team:omar'])
    chat_reads.push({ person_id: DEMO_PERSON, channel: ch, read_at: at(addDays(today, -1), '23:00') })
  chat_reads.push({ person_id: DEMO_PERSON, channel: dm('hasan', 'rania'), read_at: at(today, '00:30') })

  const req = (created_by: string, dept: string, subject: string, body: string, priority: string, status: string, assignee: string | null, daysAgo: number, replies: [string, string][] = []) => {
    const id = crypto.randomUUID(), t = at(addDays(today, -daysAgo), '17:00')
    requests.push({ id, created_by, dept, subject, body, priority, status, assignee, created_at: t, updated_at: t })
    replies.forEach(([author, body], i) => request_replies.push({ id: crypto.randomUUID(), request_id: id, author, body, created_at: at(addDays(today, -daysAgo), `1${8 + i}:00`) }))
  }
  req('karim', 'it', 'Headset crackles on the left side', 'Since yesterday. Tried another port, same thing.', 'high', 'working', 'tariq', 0, [['tariq', 'Bringing you a spare now, will check yours after the shift.']])
  req('dana', 'payroll', 'Commission for September looks short', 'I count 31 closes, the slip shows 28.', 'normal', 'open', null, 1)
  req('maya', 'hr', 'Salary certificate for a bank loan', 'Addressed to Arab Bank, please.', 'normal', 'done', 'rania', 4, [['rania', 'Ready at reception, signed and stamped.'], ['maya', 'Got it, thank you!']])
  req('salma', 'management', 'Moving to Shift A next month', 'My university timetable changed. Is there room on A?', 'normal', 'open', null, 0)
  req('basel', 'operations', 'Kitchen fridge not cooling', '', 'normal', 'working', 'hasan', 2, [['hasan', 'Engineer booked for tomorrow morning.']])
  req('hasan', 'it', 'New laptop for the second office', 'For the new HR assistant starting on the 1st.', 'normal', 'open', null, 1)
  /* the seed is written in shift times; slide it all back so its latest moment is a few minutes ago,
     whatever the time is when the demo starts */
  {
    const stamps = [...chat_messages.map(m => m.created_at), ...requests.map(q => q.created_at), ...request_replies.map(q => q.created_at)].map(s => Date.parse(s as string))
    const late = Math.max(...stamps) - (Date.now() - 5 * 60000)
    if (late > 0) {
      const back = (s: unknown) => new Date(Date.parse(s as string) - late).toISOString()
      for (const m of chat_messages) m.created_at = back(m.created_at)
      for (const x of chat_reads) x.read_at = back(x.read_at)
      for (const q of requests) { q.created_at = back(q.created_at); q.updated_at = back(q.updated_at) }
      for (const q of request_replies) q.created_at = back(q.created_at)
    }
  }

  return {
    chat_groups, chat_messages, chat_reads, requests, request_replies,
    sales_pipelines, sales_stages, sales_statuses, sales_fields, sales_records, sales_activity, sales_followups, sales_views,
    roles,
    changelogs, changelog_entries,
    sales_tree_nodes: [], sales_playbook: [],
    applications, application_events, interview_questions, interviews, interview_answers,
    shifts: SHIFTS,
    people,
    settings: [{ id: true, grace_min: 15, late_penalty: 1, fx_jod_per_usd: 0.709, hidden_groups: [] }],
    profiles: [
      { user_id: 'demo-user', person_id: DEMO_PERSON, email: 'demo@esmnt.test', role_id: 'owner', created_at: new Date().toISOString() },
      ...([['hamzeh', 'owner'], ['lina', 'team-lead'], ['omar', 'team-lead'], ['rania', 'hr'], ['tariq', 'it']] as const).map(([pid, role]) => ({
        user_id: crypto.randomUUID(), person_id: pid, email: `${pid}@esmnt.test`, role_id: role, created_at: new Date().toISOString(),
      })),
    ],
    desks, desk_items, clock_days, breaks, away, leave_requests: leave, saturdays, deals, spins, base_pay,
    commission_filings, warnings, suspensions, hr_files, hr_documents: [], courses, course_assignments, course_progress: [],
    announcements, tickets, notifications, fin_lines, dividends, bank_withdrawals,
    ...productTables(['hasan', 'hamzeh', 'tariq', 'lina']),
    product_team: ps.product_team,
  }
}
