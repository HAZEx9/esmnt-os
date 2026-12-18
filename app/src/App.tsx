// ESMNT OS · built on Quasar by Haze
import { Suspense, lazy, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { useMe } from './lib/auth'
import { AppShell } from './layout/AppShell'
import { GROUPS, allSections, homeFor } from './layout/nav'
import { switchedOff } from './domain/switches'
import { Blocked, PhoneClock } from './pages/PhoneClock'
import { Login } from './pages/Login'
import { LoadingPage } from './components/LoadingPage'
import { PageSkeleton } from './components/Skeleton'

/* Each page is its own chunk, fetched the first time it is opened. */
const page = <M,>(load: () => Promise<M>, name: keyof M) =>
  lazy(async () => ({ default: (await load())[name] as unknown as () => ReactNode }))
const Appearance = page(() => import('./pages/admin/Appearance'), 'Appearance')
const Directory = page(() => import('./pages/hr/Directory'), 'Directory')
const Today = page(() => import('./pages/ops/Today'), 'Today')
const Occupancy = page(() => import('./pages/ops/Occupancy'), 'Occupancy')
const Plus = page(() => import('./pages/ops/Plus'), 'Plus')
const Commission = page(() => import('./pages/ops/Commission'), 'Commission')
const Wheel = page(() => import('./pages/ops/Wheel'), 'Wheel')
const Announcements = page(() => import('./pages/ops/Announcements'), 'Announcements')
const Timesheet = page(() => import('./pages/hr/Timesheet'), 'Timesheet')
const Leave = page(() => import('./pages/hr/Leave'), 'Leave')
const Recruitment = page(() => import('./pages/hr/Recruitment'), 'Recruitment')
const ApplicantCard = page(() => import('./pages/hr/ApplicantCard'), 'ApplicantCard')
const StaffCard = page(() => import('./pages/hr/StaffCard'), 'StaffCard')
const People = page(() => import('./pages/hr/People'), 'People')
const Changelog = page(() => import('./pages/it/Changelog'), 'Changelog')
const Users = page(() => import('./pages/admin/Users'), 'Users')
const Pipeline = page(() => import('./pages/sales/Pipeline'), 'Pipeline')
const FollowUps = page(() => import('./pages/sales/FollowUps'), 'FollowUps')
const Stages = page(() => import('./pages/sales/Stages'), 'Stages')
const Builder = page(() => import('./pages/sales/Builder'), 'Builder')
const ProfilePage = page(() => import('./pages/Profile'), 'Profile')
const HomePage = page(() => import('./pages/Home'), 'Home')
const ChessGame = page(() => import('./pages/games/Chess'), 'Chess')
const Snake = page(() => import('./pages/games/Snake'), 'Snake')
const LanternRun = page(() => import('./pages/games/LanternRun'), 'LanternRun')
const RockDrift = page(() => import('./pages/games/RockDrift'), 'RockDrift')
const Letterlock = page(() => import('./pages/games/Letterlock'), 'Letterlock')
const HopLane = page(() => import('./pages/games/HopLane'), 'HopLane')
const Global = page(() => import('./pages/comms/Chat'), 'Global')
const Chat = page(() => import('./pages/comms/Chat'), 'Chat')
const Requests = page(() => import('./pages/comms/Requests'), 'Requests')
const Intake = page(() => import('./pages/sales/Intake'), 'Intake')
const SalesSettings = page(() => import('./pages/sales/SalesSettings'), 'SalesSettings')
const Scripts = page(() => import('./pages/sales/Scripts'), 'Scripts')
const Conduct = page(() => import('./pages/hr/Conduct'), 'Conduct')
const Documents = page(() => import('./pages/hr/Documents'), 'Documents')
const Learning = page(() => import('./pages/hr/Learning'), 'Learning')
const Owed = page(() => import('./pages/books/Owed'), 'Owed')
const Pnl = page(() => import('./pages/books/Pnl'), 'Pnl')
const MoneyOut = page(() => import('./pages/books/MoneyOut'), 'MoneyOut')
const Payroll = page(() => import('./pages/books/Payroll'), 'Payroll')
const Approvals = page(() => import('./pages/books/Approvals'), 'Approvals')
const Docs = page(() => import('./pages/books/Docs'), 'Docs')
const FloorPlan = page(() => import('./pages/it/FloorPlan'), 'FloorPlan')
const Tickets = page(() => import('./pages/it/Tickets'), 'Tickets')
const Apps = page(() => import('./pages/admin/Apps'), 'Apps')
const Shift = page(() => import('./pages/admin/Shift'), 'Shift')
const Data = page(() => import('./pages/admin/Data'), 'Data')
const WebsiteInbox = page(() => import('./pages/sales/WebsiteInbox'), 'WebsiteInbox')
const Portfolio = page(() => import('./pages/products/Portfolio'), 'Portfolio')
const Teams = page(() => import('./pages/products/Team'), 'Teams')
const ProductPage = page(() => import('./pages/products/ProductPage'), 'ProductPage')
const Customers = page(() => import('./pages/products/Customers'), 'Customers')
const Billing = page(() => import('./pages/products/Billing'), 'Billing')
const ProductUsers = page(() => import('./pages/products/ProductUsers'), 'ProductUsers')
const Flags = page(() => import('./pages/products/Flags'), 'Flags')
const Support = page(() => import('./pages/products/Support'), 'Support')
const Releases = page(() => import('./pages/products/Releases'), 'Releases')
const Audit = page(() => import('./pages/products/Audit'), 'Audit')

const BUILT: Record<string, ReactNode> = {
  '/products/portfolio': <Portfolio />,
  '/products/teams': <Teams />,
  '/products/customers': <Customers />,
  '/products/billing': <Billing />,
  '/products/users': <ProductUsers />,
  '/products/flags': <Flags />,
  '/products/support': <Support />,
  '/products/releases': <Releases />,
  '/products/audit': <Audit />,
  '/admin/appearance': <Appearance />,
  '/hr/directory': <Directory />,
  '/ops/today': <Today />,
  '/ops/occupancy': <Occupancy />,
  '/ops/plus': <Plus />,
  '/ops/commission': <Commission />,
  '/ops/wheel': <Wheel />,
  '/sales/pipeline': <Pipeline />,
  '/sales/followups': <FollowUps />,
  '/sales/intake': <Intake />,
  '/sales/scripts': <Scripts />,
  '/sales/stages': <Stages />,
  '/sales/builder': <Builder />,
  '/sales/settings': <SalesSettings />,
  '/hr/website': <WebsiteInbox />,
  '/ops/announcements': <Announcements />,
  '/comms/global': <Global />,
  '/games/chess': <ChessGame />,
  '/games/snake': <Snake />,
  '/games/lantern-run': <LanternRun />,
  '/games/rock-drift': <RockDrift />,
  '/games/letterlock': <Letterlock />,
  '/games/hop-lane': <HopLane />,
  '/comms/chat': <Chat />,
  '/comms/requests': <Requests />,
  '/hr/timesheet': <Timesheet />,
  '/hr/leave': <Leave />,
  '/hr/recruitment': <Recruitment />,
  '/hr/people': <People />,
  '/it/changelog': <Changelog />,
  '/hr/conduct': <Conduct />,
  '/hr/documents': <Documents />,
  '/hr/learning': <Learning />,
  '/books/owed': <Owed />,
  '/books/pnl': <Pnl />,
  '/books/money-out': <MoneyOut />,
  '/books/payroll': <Payroll />,
  '/books/approvals': <Approvals />,
  '/books/docs': <Docs />,
  '/it/floor-plan': <FloorPlan />,
  '/it/tickets': <Tickets />,
  '/admin/apps': <Apps />,
  '/admin/shift': <Shift />,
  '/admin/data': <Data />,
  '/admin/users': <Users />,
}

/* Signed in and linked to someone in HR, or off to the sign-in page. */
function RequireMe({ children }: { children: ReactNode }) {
  const me = useMe()
  const { pathname, search } = useLocation()
  if (me.loading || !me.session || me.unlinked) {
    if (me.loading && me.session) return <LoadingPage />
    return <Navigate to="/login" replace state={{ from: pathname + search }} />
  }
  if (me.blocked) return <Blocked kind={me.blocked} />
  if (me.phone) return <PhoneClock />          // on a phone: clock in and out, nothing else
  return <>{children}</>
}

/* a page this login may not open (its role leaves it out) sends them to one they may */
function Allowed({ path, children }: { path: string; children: ReactNode }) {
  const me = useMe()
  if (switchedOff(path, me.person?.id) || (me.pages && !me.pages.has(path))) return <Navigate to={homeFor(me)} replace />
  return <>{children}</>
}

function Landing() {
  return <Navigate to={homeFor(useMe())} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<RequireMe><AppShell /></RequireMe>}>
        <Route index element={<Landing />} />
        <Route path="/home" element={<Suspense fallback={<PageSkeleton />}><HomePage /></Suspense>} />
        <Route path="/profile" element={<Suspense fallback={<PageSkeleton />}><ProfilePage /></Suspense>} />
        {GROUPS.flatMap(g => allSections(g.sections)).filter(s => BUILT[s.path]).map(s => (
          <Route key={s.path} path={s.path} element={
            <Allowed path={s.path}><Suspense fallback={<PageSkeleton />}>{BUILT[s.path]}</Suspense></Allowed>
          } />
        ))}
        {/* the Website inbox moved from Sales to HR: old links and notifications still land on it */}
        <Route path="/sales/website" element={<Navigate to="/hr/website" replace />} />
        <Route path="/hr/recruitment/:id" element={
          <Allowed path="/hr/recruitment"><Suspense fallback={<PageSkeleton />}><ApplicantCard /></Suspense></Allowed>
        } />
        {/* anyone who can see the Directory can open a staff file; only full access can change it */}
        <Route path="/hr/people/:id" element={
          <Allowed path="/hr/directory"><Suspense fallback={<PageSkeleton />}><StaffCard /></Suspense></Allowed>
        } />
        {/* a product's own page: anyone who may open the Portfolio */}
        <Route path="/products/p/:id" element={
          <Allowed path="/products/portfolio"><Suspense fallback={<PageSkeleton />}><ProductPage /></Suspense></Allowed>
        } />
        <Route path="*" element={<Landing />} />
      </Route>
    </Routes>
  )
}
