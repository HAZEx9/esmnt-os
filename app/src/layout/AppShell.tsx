// Quasar · designed and built by Haze
import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode } from 'react'
import { Avatar } from '../components/Avatar'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { useMe } from '../lib/auth'
import { BrandMark, EsmntOsLockup } from '../components/Brand'
import { Icon } from '../components/Icon'
import { GROUPS, allSections, groupOf, homeFor, sectionOf, visibleSections, type Section } from './nav'
import { ClockBar } from '../pages/ops/ClockBar'
import { TreeButton, TreePanel } from './TreePanel'
import { useDeals } from '../data/sales'
import { spinsEarned } from '../domain/sales'
import { Bell } from './Bell'
import { useNavCounts } from './navCounts'
import { ChatDock } from './ChatDock'
import { useSettings } from '../data/settings'
import { CommandPalette, type PaletteItem } from '../components/CommandPalette'
import { applyTheme, readTheme } from '../lib/theme'
import '../styles/notices.css'

export function AppShell() {
  const me = useMe()
  const { pathname } = useLocation()
  const group = groupOf(pathname)
  const section = sectionOf(pathname)
  const deals = useDeals().data ?? []
  const extra = { spinsEarned: me.person ? spinsEarned(deals, me.person.id) : 0 }
  /* groups this site does not use are hidden for everyone; Admin is always the way back */
  const hidden = useSettings().data?.hidden_groups ?? []
  const groups = GROUPS.filter(g => g.id === 'admin' || !hidden.includes(g.id) || g.id === group?.id)

  useEffect(() => {
    document.title = section ? `${section.name} · ESMNT OS` : 'ESMNT OS'
  }, [section])

  const nav = useNavigate()
  const counts = useNavCounts()

  /* on a phone the sidebar is a drawer, opened from More in the tab bar and closed by any move */
  const [menu, setMenu] = useState(false)
  useEffect(() => { setMenu(false) }, [pathname])

  /* On a computer the sidebar rests as a strip of icons and widens over the page while the
     pointer (or keyboard focus) is in it. Groups start folded; resting on one opens it, and
     pressing its name keeps it open (press again to fold it), remembered on this device.
     The phone drawer is the full list. */
  const desk = useSyncExternalStore(cb => { const m = matchMedia('(min-width: 901px)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => matchMedia('(min-width: 901px)').matches)
  const [wide, setWide] = useState(false)
  const rail = desk && !wide
  /* each time the sidebar opens (widening on a computer, the drawer on a phone) the mark plays its
     wrap-in again: a new key remounts it, so the animation starts over */
  const [markRun, setMarkRun] = useState(0)
  useEffect(() => { if ((desk && wide) || menu) setMarkRun(n => n + 1) }, [desk, wide, menu])
  const [pinned, setPinned] = useStored<string[]>('quasar:navpinned', [])
  const pin = (id: string) => setPinned(f => (f.includes(id) ? f.filter(x => x !== id) : [...f, id]))
  const [peek, setPeek] = useState<string | null>(null)
  const side = useRef<HTMLElement>(null)
  const widen = useRef<number>(undefined), intent = useRef<number>(undefined), fold = useRef<number>(undefined)
  const aim = useRef({ id: '', x: -1, y: -1 })
  const later = (t: { current: number | undefined }, ms: number, fn: () => void) => { window.clearTimeout(t.current); t.current = window.setTimeout(fn, ms) }
  const enterSide = () => { if (desk) later(widen, 80, () => setWide(true)) }
  const leaveSide = () => { later(widen, 220, () => setWide(false)); foldPeek() }   /* a moment's grace for a pointer crossing a gap */
  const foldPeek = () => { window.clearTimeout(intent.current); aim.current.id = ''; later(fold, 220, () => setPeek(null)) }
  /* a group opens when the pointer itself comes to rest on it, not when the list slides under it */
  const aimAt = (id: string, e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    const a = aim.current, still = a.x === e.clientX && a.y === e.clientY
    a.x = e.clientX; a.y = e.clientY
    window.clearTimeout(fold.current)
    if (still || a.id === id) return
    a.id = id
    later(intent, 140, () => setPeek(id))
  }
  useEffect(() => () => { [widen, intent, fold].forEach(t => window.clearTimeout(t.current)) }, [])
  /* touch has no pointer to leave: a press outside, or going somewhere, narrows it */
  useEffect(() => {
    if (!wide) return
    const off = (e: globalThis.PointerEvent) => { if (!side.current?.contains(e.target as Node)) { setWide(false); setPeek(null) } }
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [wide])
  useEffect(() => { if (!matchMedia('(hover: hover)').matches) setWide(false) }, [pathname])

  /* Ctrl+K / ⌘K anywhere opens the palette; Esc closes whatever is open */
  const [palette, setPalette] = useState(false)
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(p => !p) }
      else if (e.key === 'Escape') { setMenu(false); setWide(false) }
    }
    document.addEventListener('keydown', on)
    return () => document.removeEventListener('keydown', on)
  }, [])

  const shown = groups.map(g => ({ g, sections: visibleSections(g, me, extra) })).filter(x => x.sections.length)
  const [theme, setTheme] = useState(readTheme)
  const items: PaletteItem[] = [
    ...shown.flatMap(({ g, sections }) => allSections(sections).filter(s => !s.disabled?.(me)).map(s => ({ id: s.path.replace(/\W+/g, '-'), label: s.name, hint: g.name, icon: s.icon, run: () => nav(s.path) }))),
    { id: 'theme', label: theme === 'dark' ? 'Switch to the light theme' : 'Switch to the dark theme', hint: 'Appearance', icon: 'moon',
      run: () => { const t = theme === 'dark' ? 'light' : 'dark'; applyTheme(t); setTheme(t) } },
  ]
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl '

  /* the phone's tab bar: the three places people go most, where they are allowed, then Search and More */
  const visible = new Set(shown.flatMap(x => x.sections.map(s => s.path)))
  const tabs = TABS.filter(t => visible.has(t.path))
  const elsewhere = Object.entries(counts).filter(([p]) => !tabs.some(t => t.path === p)).reduce((n, [, c]) => n + c, 0)

  const count = (n: number | undefined) => (n ? <i className="navcount numpop" key={n} aria-label={`${n} waiting`}>{n}</i> : null)

  /* One sidebar: every section you can open, under its group's name. */
  return (
    <div className={`shell${menu ? ' menu-open' : ''}${desk ? ' desk' : ''}${rail ? ' rail' : ''}`}>
      <aside className="side" id="sidebar" aria-label="Main menu" ref={side}
        onPointerEnter={e => { if (e.pointerType === 'mouse') enterSide() }} onPointerLeave={e => { if (e.pointerType === 'mouse') leaveSide() }}
        onFocus={e => { if (desk && e.target.matches(':focus-visible')) { window.clearTimeout(widen.current); setWide(true) } }}
        onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget) && !e.currentTarget.matches(':hover')) leaveSide() }}>
        <div className="sidehead">
          {/* the mark takes you home (in the phone drawer, it closes the drawer) */}
          <button className="brand brandbtn" aria-label={desk ? 'Home' : 'Close the menu'} title={desk ? 'Home' : 'Close the menu'}
            onClick={() => (desk ? nav(homeFor(me)) : setMenu(false))}>
            <span className="markspin"><BrandMark key={markRun} play={markRun ? 'intro' : 'live'} /></span><EsmntOsLockup key={`w${markRun}`} className="sidelock" symbol={false} play={markRun ? 'intro' : ''} />
          </button>
        </div>
        <nav className="sidenav" onPointerLeave={e => { if (e.pointerType === 'mouse') foldPeek() }}>
          {shown.map(({ g, sections }) => {
            const held = pinned.includes(g.id)
            const open = !rail && (held || peek === g.id)
            const waiting = sections.reduce((n, s) => n + (counts[s.path] ?? 0), 0)
            return (
              <div className={`navgroup g-${g.id}${open ? '' : ' folded'}${held ? ' pinned' : ''}${g.id === group?.id ? ' here' : ''}`} key={g.id}
                onPointerMove={e => aimAt(g.id, e)}>
                <button className="navlabel" aria-expanded={open} aria-pressed={held} aria-controls={`nav-${g.id}`} aria-label={rail ? g.name : undefined}
                  title={rail ? undefined : held ? `Fold ${g.name}` : `Keep ${g.name} open`}
                  onClick={() => { if (!rail) return pin(g.id); setWide(true); if (!held) pin(g.id) }}>
                  <span className="gicon"><Icon name={g.icon} /></span><span className="gname">{g.name}</span>{!open && count(waiting)}<Icon name="chevron" className="ic chev" />
                </button>
                {rail && waiting > 0 && <i className="navcount railcount">{waiting}</i>}
                <div className="navitems" id={`nav-${g.id}`} inert={!open}>
                  <div>
                    <NavItems list={sections} disabled={s => !!s.disabled?.(me)} count={p => count(counts[p])} here={pathname} />
                  </div>
                </div>
              </div>
            )
          })}
        </nav>
        <div className="sidefoot">
          <button className="searchbtn" onClick={() => setPalette(true)} title={`Go to… (${mod}K)`}>
            <Icon name="search" /><span>Go to…</span><kbd>{mod}K</kbd>
          </button>
          <Bell /><AccountButton />
        </div>
      </aside>
      <div className="scrim" onClick={() => setMenu(false)} aria-hidden="true" />
      <div className="main">
        <header className="bar">
          <div className="crumb">
            {group && <span>{group.name}</span>}
            <b>{section?.name ?? ({ '/home': 'Home', '/profile': 'My profile' } as Record<string, string>)[pathname] ?? 'ESMNT OS'}</b>
          </div>
          <TreeButton />
          <ClockBar />
        </header>
        {/* keyed by address, so each page arrives with the same short rise */}
        <main className="stage"><div className="pagein" key={pathname}><Outlet /></div></main>
        <nav className="tabbar" aria-label="Quick links">
          {tabs.map(t => (
            <NavLink key={t.path} to={t.path} className={({ isActive }) => `tab${isActive ? ' on' : ''}`}>
              <Icon name={t.icon} /><span>{t.name}</span>{count(counts[t.path])}
            </NavLink>
          ))}
          <button className="tab" onClick={() => setPalette(true)}><Icon name="search" /><span>Go to</span></button>
          <button className="tab" onClick={() => setMenu(true)} aria-controls="sidebar" aria-expanded={menu}>
            <Icon name="more" /><span>More</span>{count(elsewhere)}
          </button>
        </nav>
      </div>
      {me.person && visible.has('/comms/chat') && <ChatDock unread={{ global: counts['/comms/global'] ?? 0, chats: counts['/comms/chat'] ?? 0 }} />}
      <TreePanel />
      <CommandPalette open={palette} onClose={() => setPalette(false)} items={items} />
    </div>
  )
}

const TABS = [
  { path: '/ops/today', name: 'Today', icon: 'clock' },
  { path: '/comms/chat', name: 'Chat', icon: 'chat' },
  { path: '/hr/leave', name: 'Leave', icon: 'leaf' },
]

/** a piece of state kept in this device's storage */
function useStored<T>(key: string, initial: T) {
  const [v, setV] = useState<T>(() => {
    try { const s = localStorage.getItem(key); return s === null ? initial : (JSON.parse(s) as T) } catch { return initial }
  })
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* private mode: it just won't stick */ } }, [key, v])
  return [v, setV] as const
}

function AccountButton() {
  const me = useMe()
  const name = me.person?.name ?? 'Signed in'
  /* your profile is a page of its own: details, team, password, sign out, preferences */
  return (
    <div className="acc">
      <NavLink to="/profile" className={({ isActive }) => `accbtn${isActive ? ' on' : ''}`} title="My profile" aria-label="My profile">
        <Avatar id={me.person?.id} name={name} size={30} /><b className="acclbl">{name}</b>
      </NavLink>
    </div>
  )
}

/* The entries of one menu group. A locked entry (the wheel while it is switched off) stays in
   place, greyed out with a lock, and opens nothing; an entry with children opens and closes a
   sub-menu of its own, which stays open while you are on one of its pages. */
function NavItems({ list, disabled, count, here, depth = 0 }: {
  list: Section[]; disabled: (s: Section) => boolean; count: (path: string) => ReactNode; here: string; depth?: number
}) {
  const [open, setOpen] = useState<string[]>(() => list.filter(s => s.children && allSections(s.children).some(c => here.startsWith(c.path))).map(s => s.path))
  return (
    <>
      {list.map(s => {
        if (disabled(s)) return (
          <span key={s.path} className="sideitem locked" aria-disabled="true" title={`${s.name} is locked`} style={depth ? { paddingLeft: 10 + depth * 14 } : undefined}>
            <Icon name={s.icon} /><b>{s.name}</b><Icon name="lock" className="ic lockic" />
          </span>
        )
        if (s.children) {
          const isOpen = open.includes(s.path)
          return (
            <div key={s.path} className="subnav">
              <button type="button" className="sideitem subhead" aria-expanded={isOpen} style={depth ? { paddingLeft: 10 + depth * 14 } : undefined}
                onClick={() => setOpen(o => (o.includes(s.path) ? o.filter(x => x !== s.path) : [...o, s.path]))}>
                <Icon name={s.icon} /><b>{s.name}</b><Icon name="chevron" className={`ic subchev${isOpen ? ' open' : ''}`} />
              </button>
              {isOpen && <NavItems list={s.children} disabled={disabled} count={count} here={here} depth={depth + 1} />}
            </div>
          )
        }
        return (
          <NavLink key={s.path} to={s.path} className={({ isActive }) => `sideitem${isActive ? ' on' : ''}`} style={depth ? { paddingLeft: 10 + depth * 14 } : undefined}>
            <Icon name={s.icon} /><b>{s.name}</b>{count(s.path)}
          </NavLink>
        )
      })}
    </>
  )
}
