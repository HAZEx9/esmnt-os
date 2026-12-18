// Quasar · designed and built by Haze
import type { Me } from '../lib/auth'
import { GAMES_FOR, SWITCHES, switchedOff } from '../domain/switches'

/* The groups, most used first. Books is the money, HR the people record, IT the room and its kit,
   Operations the floor as it runs today, Admin the settings. Each working group carries
   its own colour, which the side menu borrows so you always know where you are. */
export interface Section {
  path: string
  name: string
  icon: string
  /** hidden for this person (the books unless you run the floor, and so on) */
  locked?: (me: Me, extra: NavExtra) => boolean
  /** shown, but greyed out with a lock and not openable (the wheel while it is switched off) */
  disabled?: (me: Me) => boolean
  /** a sub-menu: the entry opens and closes a list of its own (Admin › More › Mini-games) */
  children?: Section[]
}
export interface Group {
  id: 'products' | 'books' | 'hr' | 'it' | 'ops' | 'comms' | 'sales' | 'games' | 'admin'
  name: string
  icon: string
  sections: Section[]
}

/** facts some rules need beyond who you are */
export interface NavExtra { spinsEarned: number }

const notFull = (me: Me) => !me.can.full
const notBooks = (me: Me) => !me.can.books
const notProducts = (me: Me) => !me.can.products

const GAMES: Section[] = [
  { path: '/games/chess', name: 'Chess', icon: 'board' },
  { path: '/games/snake', name: 'Snake', icon: 'leaf' },
  { path: '/games/lantern-run', name: 'Lantern Run', icon: 'star' },
  { path: '/games/rock-drift', name: 'Rock Drift', icon: 'rocket' },
  { path: '/games/letterlock', name: 'Letterlock', icon: 'book' },
  { path: '/games/hop-lane', name: 'Hop Lane', icon: 'tree' },
]
/** every page a menu can lead to, sub-menus included */
export const allSections = (list: Section[]): Section[] => list.flatMap(s => (s.children ? allSections(s.children) : [s]))

export const GROUPS: Group[] = [
  /* ESMNT OS: the back office for every ESMNT product. The portfolio and each product's page, the
     customers across all of them, billing (owners and Handle billing only), product users, flags,
     one support inbox, releases and incidents, and the audit log of every change */
  { id: 'products', name: 'Products', icon: 'layers', sections: [
    { path: '/products/portfolio', name: 'Portfolio', icon: 'layers', locked: me => !me.can.products && !me.myProducts.length },
    { path: '/products/teams', name: 'Teams', icon: 'people', locked: notProducts },
    { path: '/products/customers', name: 'Customers', icon: 'brief', locked: notProducts },
    { path: '/products/billing', name: 'Billing', icon: 'coin', locked: me => !me.can.billing },
    { path: '/products/users', name: 'Product users', icon: 'people', locked: notProducts },
    { path: '/products/flags', name: 'Feature flags', icon: 'filter', locked: notProducts },
    { path: '/products/support', name: 'Support', icon: 'inbox', locked: notProducts },
    { path: '/products/releases', name: 'Releases & status', icon: 'rocket', locked: notProducts },
    { path: '/products/audit', name: 'Audit log', icon: 'sheet', locked: me => !me.can.productAdmin && !me.can.billing },
  ] },
  /* talking to each other: news from the top, Global (everyone, no way out), team and group chats,
     a direct chat with anyone, and requests to a department (Announcements keeps its old address) */
  { id: 'comms', name: 'Communication', icon: 'chat', sections: [
    { path: '/ops/announcements', name: 'Announcements', icon: 'horn' },
    { path: '/comms/global', name: 'Global', icon: 'globe' },
    { path: '/comms/chat', name: 'Chat', icon: 'chat' },
    { path: '/comms/requests', name: 'Requests', icon: 'inbox' },
  ] },
  /* the sales pipeline, as in Rackd: records through stages, follow-ups, and the settings behind it;
     Plus and the Wheel live here too (their addresses still start /ops so old links and roles hold) */
  { id: 'sales', name: 'Sales', icon: 'funnel', sections: [
    { path: '/sales/pipeline', name: 'Pipeline', icon: 'funnel' },
    { path: '/sales/intake', name: 'Intake', icon: 'brief' },
    { path: '/sales/followups', name: 'Follow-ups', icon: 'calendar' },
    /* the call tree behind the top bar's Tree button, with scripts, rebuttals and methods; managers edit */
    { path: '/sales/scripts', name: 'Scripts & rebuttals', icon: 'branch' },
    { path: '/ops/plus', name: 'Plus', icon: 'rocket' },
    /* reps unlock it by earning a spin; whoever oversees the floor always sees it */
    { path: '/ops/wheel', name: 'Wheel', icon: 'star', locked: (me, x) => SWITCHES.wheel && !me.can.full && x.spinsEarned < 1, disabled: () => !SWITCHES.wheel },
    { path: '/sales/stages', name: 'Stages & statuses', icon: 'layers', locked: notFull },
    { path: '/sales/builder', name: 'Pipeline builder', icon: 'filter', locked: notFull },
    { path: '/sales/settings', name: 'Sales settings', icon: 'gear', locked: notFull },
  ] },
  { id: 'hr', name: 'HR', icon: 'people', sections: [
    { path: '/hr/directory', name: 'Directory', icon: 'tree' },
    { path: '/hr/conduct', name: 'Conduct', icon: 'board' },
    /* contracts, warnings and letters, filled from the HR file: personal details, so full access only */
    { path: '/hr/documents', name: 'Documents', icon: 'sheet', locked: notFull },
    { path: '/hr/learning', name: 'L&D', icon: 'book' },
    { path: '/hr/timesheet', name: 'Timesheet', icon: 'sheet' },
    { path: '/hr/leave', name: 'Leave', icon: 'leaf' },
    /* candidates are not staff: only whoever runs the floor sees them */
    { path: '/hr/recruitment', name: 'Recruitment', icon: 'brief', locked: notFull },
    /* everything else people send through the Legacy website's forms (contact for now); it used to
       live under Sales at /sales/website, which still redirects here */
    { path: '/hr/website', name: 'Website inbox', icon: 'inbox', locked: notFull },
    /* everyone, past and present, and applicants: personal details, so the same rule */
    { path: '/hr/people', name: 'People', icon: 'people', locked: notFull },
  ] },
  { id: 'ops', name: 'Operations', icon: 'rocket', sections: [
    { path: '/ops/today', name: 'Today', icon: 'clock' },
    { path: '/ops/occupancy', name: 'Occupancy', icon: 'people' },
  ] },
  { id: 'it', name: 'IT', icon: 'plan', sections: [
    { path: '/it/floor-plan', name: 'Floor plan', icon: 'plan' },
    { path: '/it/tickets', name: 'Tickets', icon: 'box' },
    { path: '/it/changelog', name: 'Change log', icon: 'sheet' },
  ] },
  { id: 'books', name: 'Books', icon: 'coin', sections: [
    { path: '/books/owed', name: 'What you are owed', icon: 'coin' },
    /* the money side of closes; its address still starts /ops */
    { path: '/ops/commission', name: 'Commission', icon: 'coin' },
    { path: '/books/pnl', name: 'P&L', icon: 'box', locked: notBooks },
    { path: '/books/money-out', name: 'Money out', icon: 'coin', locked: notBooks },
    { path: '/books/payroll', name: 'Payroll', icon: 'sheet' },
    { path: '/books/approvals', name: 'Approvals', icon: 'board' },
    { path: '/books/docs', name: 'Docs', icon: 'box' },
  ] },
  /* a break between calls: chess, snake, and four of our own; while switched off they sit under
     Admin › More › Mini-games, for Hasan only */
  { id: 'games', name: 'Mini-games', icon: 'game', sections: SWITCHES.games ? GAMES : [] },
  { id: 'admin', name: 'Admin', icon: 'gear', sections: [
    /* logins (make, reset, lock, remove), roles and permissions: owners and whoever is given 'Manage users' */
    { path: '/admin/users', name: 'Users & logins', icon: 'people', locked: me => !me.can.users },
    { path: '/admin/appearance', name: 'Appearance', icon: 'star' },
    { path: '/admin/apps', name: 'Apps', icon: 'board' },
    { path: '/admin/shift', name: 'Shift', icon: 'clock', locked: notFull },
    { path: '/admin/data', name: 'Data', icon: 'box', locked: notFull },
    { path: '/admin/more', name: 'More', icon: 'box', locked: me => SWITCHES.games || !GAMES_FOR.includes(me.person?.id ?? ''), children: [
      { path: '/games', name: 'Mini-games', icon: 'game', children: GAMES },
    ] },
  ] },
]

export const HOME = '/home'

/** addresses that belong to a section without starting with it (a product's own page) */
const alias = (pathname: string) => (pathname.startsWith('/products/p/') ? '/products/portfolio' : pathname)

export function groupOf(pathname: string) {
  pathname = alias(pathname)
  return GROUPS.find(g => allSections(g.sections).some(s => pathname.startsWith(s.path)))
}
export function sectionOf(pathname: string) {
  pathname = alias(pathname)
  for (const g of GROUPS) for (const s of allSections(g.sections)) if (pathname.startsWith(s.path)) return s
  return undefined
}
/** the sections this login may open: the page's own rule, and (once they have a role) their pages */
export function visibleSections(g: Group, me: Me, extra: NavExtra = { spinsEarned: 0 }) {
  return g.sections.filter(s => !switchedOff(s.path, me.person?.id) && !s.locked?.(me, extra) && (!me.pages || me.pages.has(s.path)))
}
/** where to land: Home, which everyone may open (it only shows what you are allowed) */
export function homeFor(_me: Me) {
  return HOME
}
