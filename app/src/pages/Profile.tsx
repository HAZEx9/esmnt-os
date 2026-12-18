// Quasar · designed and built by Haze
import { useState } from 'react'
import { Avatar } from '../components/Avatar'
import { useNavigate } from 'react-router'
import { useMe } from '../lib/auth'
import { supabase } from '../lib/supabase'
import { useRoles } from '../data/users'
import { useTimeCtx } from '../data/time'
import { shiftOf } from '../domain/time'
import { fromYmd, longDate } from '../domain/dates'
import { applyNavTone, applyTheme, readNavTone, readTheme, type NavTone, type Theme } from '../lib/theme'
import { ask } from '../components/Ask'
import { toast } from '../components/Toast'
import { Icon } from '../components/Icon'
import { AvatarStudio } from '../components/AvatarStudio'
import '../styles/sales.css'   // the small two- and three-way switches
import '../styles/profile.css'

/** how long since a date, in years and months */
function tenure(from: string) {
  const a = fromYmd(from), b = new Date()
  let m = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth()
  if (b.getDate() < a.getDate()) m--
  if (m < 1) return 'less than a month'
  const y = Math.floor(m / 12), r = m % 12
  return [y && `${y} year${y > 1 ? 's' : ''}`, r && `${r} month${r > 1 ? 's' : ''}`].filter(Boolean).join(' and ')
}

/* My profile: who you are on record, your team, your login and your preferences on this
   device. Your details are kept by HR, so changes go through them. */
export function Profile() {
  const me = useMe()
  const nav = useNavigate()
  const roles = useRoles(!!me.profile?.role_id).data ?? []
  const { ctx } = useTimeCtx()
  const [theme, setTheme] = useState<Theme>(readTheme())
  const [tone, setTone] = useState<NavTone>(readNavTone())
  const [studio, setStudio] = useState(false)
  const p = me.person
  if (!p) return null

  const manager = me.everyone.find(x => x.id === p.manager_id)
  const team = me.people.filter(x => x.manager_id === p.id)
  const role = roles.find(r => r.id === me.profile?.role_id)
  const sh = ctx ? shiftOf(ctx, p.id) : null
  const loginEmail = me.session?.user.email ?? me.profile?.email ?? ''

  async function changePassword() {
    const v = await ask({
      title: 'Change your password', ok: 'Change password',
      fields: [
        { name: 'pw', label: 'New password', type: 'password', required: true },
        { name: 'pw2', label: 'The same again', type: 'password', required: true },
      ],
      validate: v => v.pw.length < 12 ? 'Use at least 12 characters.' : v.pw !== v.pw2 ? 'The two do not match.' : '',
    })
    if (!v) return
    const { error } = await supabase.auth.updateUser({ password: v.pw })
    toast(error ? `Could not change the password: ${error.message}` : 'Password changed')
  }
  async function signOut() {
    if (!(await ask({ title: 'Sign out?', intro: 'You will need your email and password to come back in.', ok: 'Sign out', fields: [] }))) return
    await me.signOut(); nav('/login')
  }

  const rows: [string, string | null | undefined][] = [
    ['Job title', p.title],
    ['Work email', p.email],
    ['Phone', p.phone],
    ['Badge', p.badge],
    ['Started', p.start_date ? `${longDate(p.start_date)} · ${tenure(p.start_date)}` : null],
    ['Birthday', p.dob ? fromYmd(p.dob).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) : null],
  ]

  return (
    <div className="page wide profile">
      {studio && <AvatarStudio id={p.id} name={p.name} onClose={() => setStudio(false)} />}
      <section className="profhero">
        <button className="profav" onClick={() => setStudio(true)} title="Change your cat" aria-label="Change your cat">
          <Avatar id={p.id} name={p.name} size={88} />
          <span className="profedit">Edit</span>
        </button>
        <div className="profwho">
          <h1>{p.name}</h1>
          <p>{[p.title, sh ? `${sh.name}, ${sh.start_time}–${sh.end_time}` : null].filter(Boolean).join(' · ')}</p>
          <div className="proftags">
            {role && <span className="ptag">{role.name}</span>}
            {p.owner && role?.name !== 'Owner' && <span className="ptag gold">Owner</span>}
            {manager && <span className="ptag soft">Reports to {manager.name}</span>}
            {team.length > 0 && <span className="ptag soft">Leads {team.length}</span>}
          </div>
        </div>
        <button className="btn ghost" onClick={() => setStudio(true)}>🐱 Change cat</button>
      </section>

      <div className="profgrid">
        <section className="card profcard" aria-label="Your details">
          <header><h2>Your details</h2><small>Kept by HR - ask them to change anything here</small></header>
          <dl className="profdl">
            {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className={v ? '' : 'muted'}>{v || 'Not on record'}</dd></div>)}
          </dl>
        </section>

        <section className="card profcard" aria-label="Your team">
          <header><h2>Your team</h2></header>
          {manager && (
            <div className="profperson">
              <Avatar id={manager.id} name={manager.name} size={34} />
              <span><b>{manager.name}</b><small>{manager.title || 'Your lead'} · your lead</small></span>
            </div>
          )}
          {team.length > 0 ? (
            <>
              <h3 className="profsub">Reporting to you</h3>
              <div className="profteam">
                {team.map(x => (
                  <div key={x.id} className="profperson">
                    <Avatar id={x.id} name={x.name} size={34} /><span><b>{x.name}</b><small>{x.title || ''}</small></span>
                  </div>
                ))}
              </div>
            </>
          ) : !manager && <p className="bempty">Nobody above or below you on the org chart.</p>}
          <button className="btn mini ghost proflink" onClick={() => nav('/hr/directory')}>Open the directory</button>
        </section>

        <section className="card profcard" aria-label="Sign-in">
          <header><h2>Sign-in</h2></header>
          <div className="profrow">
            <span className="profico"><Icon name="people" /></span>
            <span><b>{loginEmail || 'No email'}</b><small>The email you sign in with</small></span>
          </div>
          <div className="profacts">
            <button className="btn ghost" onClick={changePassword}>Change password</button>
            <button className="btn ghost danger" onClick={signOut}>Sign out</button>
          </div>
        </section>

        <section className="card profcard" aria-label="On this device">
          <header><h2>On this device</h2><small>Only changes how ESMNT OS looks here</small></header>
          <div className="profpref">
            <span>Theme</span>
            <div className="seg2" role="radiogroup" aria-label="Theme">
              {(['dark', 'light'] as Theme[]).map(t => (
                <button key={t} role="radio" aria-checked={theme === t} className={theme === t ? 'on' : ''} onClick={() => { applyTheme(t); setTheme(t) }}>{t === 'dark' ? 'Dark' : 'Light'}</button>
              ))}
            </div>
          </div>
          <div className="profpref">
            <span>Sidebar icons</span>
            <div className="seg2" role="radiogroup" aria-label="Sidebar icons">
              {([['colour', 'Colourful'], ['subtle', 'Subtle'], ['plain', 'Plain']] as [NavTone, string][]).map(([t, n]) => (
                <button key={t} role="radio" aria-checked={tone === t} className={tone === t ? 'on' : ''} onClick={() => { applyNavTone(t); setTone(t) }}>{n}</button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
