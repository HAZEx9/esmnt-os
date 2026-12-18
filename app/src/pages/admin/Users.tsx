// Quasar · designed and built by Haze
import { useEffect, useState } from 'react'
import { Avatar } from '../../components/Avatar'
import { useMe } from '../../lib/auth'
import { GROUPS } from '../../layout/nav'
import { DEVICES, POWERS, effective, useProfiles, useRoles, useUserAdmin, type Device, type Power, type Profile, type Role } from '../../data/users'
import { type Person } from '../../domain/people'
import { ask } from '../../components/Ask'
import { toast } from '../../components/Toast'
import { PageSkeleton } from '../../components/Skeleton'
import { CredsCard, type Creds } from '../../components/Creds'
import '../../styles/directory.css'
import '../../styles/recruit.css'
import '../../styles/users.css'

const ALL_PAGES = GROUPS.map(g => ({ group: g.name, pages: g.sections.map(s => ({ path: s.path, name: s.name })) }))

/* who may post announcements is the owners' call alone; the database holds to it too */
function useOwnerOnly() {
  const me = useMe()
  return (p: Power) => (p === 'announce' || p === 'billing') && !me.can.owner
}

/* Admin › Users. Who can sign in, as what role, on which devices; suspend and restore; and
   what each role is allowed. Owners and holders of 'Manage users' only. */
export function Users() {
  const me = useMe()
  const roles = useRoles()
  const profiles = useProfiles(me.can.users)
  const [tab, setTab] = useState<'users' | 'roles'>('users')
  const [open, setOpen] = useState<string | null>(null)
  const [creds, setCreds] = useState<Creds | null>(null)
  const newUser = useNewUser(roles.data ?? [], profiles.data ?? [], setCreds)
  if (!roles.data || !profiles.data) return <PageSkeleton />
  return (
    <div className="page wide users">
      <header className="page-head">
        <div>
          <h1>Users &amp; logins</h1>
          <p>Make logins, reset passwords, lock people out, and set what each role may do.</p>
        </div>
        <button className="btn" onClick={() => { setTab('users'); newUser() }}>+ New user</button>
      </header>
      <div className="segtabs" role="tablist" aria-label="Users">
        <button role="tab" aria-selected={tab === 'users'} className={tab === 'users' ? 'on' : ''} onClick={() => setTab('users')}>Users <span className="segn">{profiles.data.length}</span></button>
        <button role="tab" aria-selected={tab === 'roles'} className={tab === 'roles' ? 'on' : ''} onClick={() => setTab('roles')}>Roles <span className="segn">{roles.data.length}</span></button>
      </div>
      {tab === 'users'
        ? <UserList roles={roles.data} profiles={profiles.data} onOpen={setOpen} onCreds={setCreds} newUser={newUser} />
        : <RoleEditor roles={roles.data} profiles={profiles.data} />}
      {open && <PermissionsPanel userId={open} roles={roles.data} profiles={profiles.data} onClose={() => setOpen(null)} />}
      {creds && <CredsCard c={creds} onClose={() => setCreds(null)} />}
    </div>
  )
}

/* ------------------------------------------------------------------ the users */
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/* "+ New user": an existing person without a login, or someone not in Quasar yet (a person
   record is made first). The password is made here and shown once, afterwards. */
function useNewUser(roles: Role[], profiles: Profile[], onCreds: (c: Creds) => void) {
  const me = useMe()
  const admin = useUserAdmin()
  return async (preset?: Person) => {
    const without = me.people.filter(p => !profiles.some(l => l.person_id === p.id)).sort((a, b) => a.name.localeCompare(b.name))
    const NEW = '__new'
    const v = await ask({
      title: preset ? `Create a login for ${preset.name}` : 'New user',
      ok: 'Create login',
      intro: 'ESMNT OS makes a temporary password and shows it to you once. They pick their own the first time they sign in.',
      fields: [
        ...(preset ? [] : [{ name: 'person', label: 'Who', type: 'select' as const, required: true, value: without[0]?.id ?? NEW,
          options: [...without.map(p => ({ value: p.id, label: `${p.name}${p.title ? ` · ${p.title}` : ''}` })), { value: NEW, label: '+ Someone new (not in ESMNT OS yet)' }] }]),
        ...(preset ? [] : [
          { name: 'alias', label: 'Alias (the name everyone sees)', placeholder: 'Only for someone new', pair: true },
          { name: 'name', label: 'Real name (HR only)', placeholder: 'Only for someone new', pair: true },
          { name: 'title', label: 'Their job title', placeholder: 'Sales agent' },
        ]),
        { name: 'email', label: 'Sign-in email', type: 'email' as const, value: preset?.email ?? '', required: true },
        { name: 'role', label: 'Role', type: 'select' as const, value: roles.find(r => r.id === 'agent')?.id ?? '', options: [{ value: '', label: 'No role (org chart decides)' }, ...roles.map(r => ({ value: r.id, label: r.name }))], pair: true },
        { name: 'device', label: 'Can use', type: 'select' as const, value: 'any', required: true, options: DEVICES.map(d => ({ value: d.id, label: d.name })), pair: true },
      ],
      validate: v => (!preset && v.person === NEW && !v.name) ? 'Type the new person’s real name.'
        : !EMAIL.test(v.email) ? 'That email does not look right.'
        : profiles.some(l => l.email?.toLowerCase() === v.email.toLowerCase()) ? 'That email already has a login.' : '',
    })
    if (!v) return
    try {
      let personId = preset?.id ?? v.person
      let name = preset?.name ?? me.people.find(p => p.id === personId)?.name ?? v.name
      if (!preset && v.person === NEW) { personId = await admin.addPerson(v.name, v.title, v.email, v.alias); name = v.alias || v.name }
      const password = await admin.createLogin(personId, v.email.toLowerCase(), v.role || null, v.device as Device)
      onCreds({ name, email: v.email.toLowerCase(), password, fresh: true })
    } catch (e) { toast((e as Error).message) }
  }
}

function UserList({ roles, profiles, onOpen, onCreds, newUser }: { roles: Role[]; profiles: Profile[]; onOpen: (userId: string) => void; onCreds: (c: Creds) => void; newUser: (p?: Person) => void }) {
  const me = useMe()
  const admin = useUserAdmin()
  const [q, setQ] = useState('')
  const loginOf = (p: Person) => profiles.find(x => x.person_id === p.id)
  const needle = q.trim().toLowerCase()
  const staff = me.people
    .filter(p => !needle || `${p.name} ${p.title ?? ''} ${loginOf(p)?.email ?? ''}`.toLowerCase().includes(needle))
    .sort((a, b) => +!loginOf(a) - +!loginOf(b) || a.name.localeCompare(b.name))
  const counts = { all: profiles.length, locked: profiles.filter(p => p.status === 'suspended').length, temp: profiles.filter(p => p.must_change_password).length }

  async function reset(p: Person, l: Profile) {
    if (!await ask({ title: `Reset ${p.name}'s password?`, ok: 'Reset password', fields: [],
      intro: 'ESMNT OS makes a new temporary password and shows it to you once. Their old password stops working, they are signed out everywhere, and they pick their own at the next sign-in.' })) return
    try { onCreds({ name: p.name, email: l.email ?? '', password: await admin.resetPassword(p.id), fresh: false }) }
    catch (e) { toast((e as Error).message) }
  }
  async function resetTwoStep(p: Person) {
    if (!await ask({ title: `Reset ${p.name}'s two-step sign-in?`, ok: 'Reset two-step', fields: [],
      intro: 'For a lost or new phone. Their authenticator app stops working for ESMNT OS, they are signed out everywhere, and they set up a new one at their next sign-in. Check it is really them asking first.' })) return
    admin.resetTwoStep(p.id).then(() => toast(`${p.name} sets up two-step again at next sign-in`)).catch(e => toast((e as Error).message))
  }
  async function lock(p: Person) {
    const v = await ask({ title: `Lock ${p.name} out?`, ok: 'Lock', intro: 'They are signed out and cannot sign in or see anything until you unlock them. Their records stay.',
      fields: [{ name: 'reason', label: 'Reason (they will see it)', placeholder: 'Pending a conduct review' }] })
    if (v) admin.suspend(p.id, v.reason.trim()).then(() => toast(`${p.name} locked`)).catch(e => toast(e.message))
  }
  async function remove(p: Person) {
    if (await ask({ title: `Remove ${p.name}'s login?`, intro: 'They will not be able to sign in. Their records stay; you can create a new login later.', ok: 'Remove login', fields: [] }))
      admin.removeLogin(p.id).then(() => toast('Login removed')).catch(e => toast(e.message))
  }

  return (
    <>
      <div className="tiles">
        <div className="tile static"><span>Logins</span><b>{counts.all}</b></div>
        <div className="tile static t-miss"><span>Locked</span><b>{counts.locked}</b></div>
        <div className="tile static"><span>Temporary password</span><b>{counts.temp}</b></div>
        <div className="tile static"><span>No login yet</span><b>{me.people.length - me.people.filter(loginOf).length}</b></div>
      </div>
      <div className="rbar">
        <input className="input" type="search" placeholder="Search people or emails" aria-label="Search users" value={q} onChange={e => setQ(e.target.value)} style={{ flex: '1 1 280px' }} />
      </div>
      <div className="ftable ulist" role="table" aria-label="Users">
        <div className="frow fhead" role="row">
          <span role="columnheader">Person</span><span role="columnheader">Role</span><span role="columnheader">Can use</span>
          <span role="columnheader">Status</span><span role="columnheader" className="r"><span className="sr">Actions</span></span>
        </div>
        <div className="tlist">
          {staff.map(p => {
            const l = loginOf(p)
            const self = p.id === me.person?.id
            /* an owner's login only an owner may change (the API refuses anyone else too) */
            const guarded = !!p.owner && !me.can.owner
            return (
              <div className="frow" role="row" key={p.id}>
                <span className="fwho" role="cell">
                  <Avatar id={p.id} name={p.name} size={32} />
                  <span><b>{p.name}{(self || p.owner) && <small className="you"> {[self && 'you', p.owner && 'owner'].filter(Boolean).join(' · ')}</small>}</b><small>{l?.email ?? 'No login yet'}</small></span>
                </span>
                <span role="cell">
                  {l ? (
                    <select className="input usel" aria-label={`Role for ${p.name}`} value={l.role_id ?? ''} disabled={guarded}
                      onChange={e => admin.updateProfile(l.user_id, { role_id: e.target.value || null }).catch(er => toast(er.message))}>
                      <option value="">No role</option>{roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                    </select>
                  ) : <span className="muted">–</span>}
                </span>
                <span role="cell">
                  {l ? (
                    <select className="input usel" aria-label={`Devices for ${p.name}`} value={l.device} disabled={guarded}
                      onChange={e => admin.updateProfile(l.user_id, { device: e.target.value as Device }).catch(er => toast(er.message))}>
                      {DEVICES.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  ) : <span className="muted">–</span>}
                </span>
                <span role="cell">
                  {!l ? <span className="rpill">No login</span>
                    : l.status === 'suspended' ? <span className="rpill sus" title={l.suspended_reason || undefined}>Locked</span>
                    : l.must_change_password ? <span className="rpill app" title="Signed in with a password someone else set; must pick their own">Temporary</span>
                    : <span className="rpill ok">Active</span>}
                </span>
                <span role="cell" className="fact uact">
                  {guarded ? <span className="muted" style={{ fontSize: 'var(--fs-xs)' }}>Only an owner can change this</span>
                    : !l ? <button className="btn mini" onClick={() => newUser(p)}>Create login</button> : <>
                    <button className="btn mini ghost" onClick={() => onOpen(l.user_id)}>Permissions</button>
                    {!self && <button className="btn mini ghost" onClick={() => reset(p, l)}>Reset password</button>}
                    {!self && me.can.users && <button className="btn mini ghost" onClick={() => resetTwoStep(p)}>Reset two-step</button>}
                    {!self && (l.status === 'suspended'
                      ? <button className="btn mini ghost" onClick={() => admin.unsuspend(p.id).then(() => toast(`${p.name} unlocked`)).catch(e => toast(e.message))}>Unlock</button>
                      : <button className="btn mini ghost" onClick={() => lock(p)}>Lock</button>)}
                    {!self && <button className="btn mini danger" onClick={() => remove(p)}>Remove</button>}
                  </>}
                </span>
              </div>
            )
          })}
          {!staff.length && <div className="fempty">Nobody matches “{q}”.</div>}
        </div>
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ one user's permissions */
function PermissionsPanel({ userId, roles, profiles, onClose }: { userId: string; roles: Role[]; profiles: Profile[]; onClose: () => void }) {
  const ownerOnly = useOwnerOnly()
  const me = useMe()
  const admin = useUserAdmin()
  const l = profiles.find(p => p.user_id === userId)
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose])
  if (!l) return null
  const person = me.everyone.find(p => p.id === l.person_id)
  const role = roles.find(r => r.id === l.role_id)
  const eff = effective(role, l)
  const save = (patch: Partial<Profile>) => admin.updateProfile(l.user_id, patch).catch(e => toast(e.message))

  /* ticking a page or power: against the role, so the difference is stored as added or removed */
  function togglePage(path: string, on: boolean) {
    const inRole = !!role?.pages.includes(path)
    save(inRole
      ? { removed_pages: on ? l!.removed_pages.filter(x => x !== path) : [...l!.removed_pages, path] }
      : { extra_pages: on ? [...l!.extra_pages, path] : l!.extra_pages.filter(x => x !== path) })
  }
  function togglePower(p: Power, on: boolean) {
    const inRole = !!role?.powers.includes(p)
    save(inRole
      ? { removed_powers: on ? l!.removed_powers.filter(x => x !== p) : [...l!.removed_powers, p] }
      : { extra_powers: on ? [...l!.extra_powers, p] : l!.extra_powers.filter(x => x !== p) })
  }
  const overrides = l.extra_pages.length + l.removed_pages.length + l.extra_powers.length + l.removed_powers.length
  const mark = (inRole: boolean, on: boolean) => (inRole && !on ? <em className="ovr rem">removed</em> : !inRole && on ? <em className="ovr add">added</em> : null)

  return (
    <>
      <div className="panelscrim" onClick={onClose} />
      <section className="panel wide" role="dialog" aria-label={`Permissions for ${person?.name}`}>
        <div className="phead">
          <div className="titles"><h2>{person?.name ?? 'User'}</h2><span className="psub">{l.email}</span></div>
          <button className="close" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="pscroll">
          <div className="two">
            <label className="field"><span>Role</span>
              <select value={l.role_id ?? ''} onChange={e => save({ role_id: e.target.value || null })}>
                <option value="">No role (org chart decides)</option>{roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select></label>
            <label className="field"><span>Can use</span>
              <select value={l.device} onChange={e => save({ device: e.target.value as Device })}>{DEVICES.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
          </div>
          {!role ? <p className="tnote">With no role, what they can open and do follows the org chart, as it always has. Pick a role to set it here.</p> : <>
            <div className="psec row"><h3>Powers</h3>{overrides > 0 && <button className="btn mini ghost" onClick={() => save({ extra_pages: [], removed_pages: [], extra_powers: [], removed_powers: [] })}>Reset to {role.name}</button>}</div>
            {POWERS.map(p => {
              const on = eff.powers.has(p.id)
              return (
                <label key={p.id} className="perm" title={ownerOnly(p.id) ? 'Only an owner can change this.' : undefined}>
                  <input type="checkbox" checked={on} disabled={ownerOnly(p.id)} onChange={e => togglePower(p.id, e.target.checked)} />
                  <span><b>{p.name}{mark(!!role.powers.includes(p.id), on)}</b><small>{p.detail}</small></span>
                </label>
              )
            })}
            <h3 className="psec">Pages</h3>
            {ALL_PAGES.map(g => (
              <fieldset key={g.group} className="permgroup">
                <legend>{g.group}</legend>
                {g.pages.map(pg => {
                  const on = eff.pages.has(pg.path)
                  return (
                    <label key={pg.path} className="perm compact">
                      <input type="checkbox" checked={on} onChange={e => togglePage(pg.path, e.target.checked)} />
                      <span><b>{pg.name}{mark(!!role.pages.includes(pg.path), on)}</b></span>
                    </label>
                  )
                })}
              </fieldset>
            ))}
          </>}
        </div>
        <div className="pfoot"><span className="muted" style={{ flex: 1, fontSize: 'var(--fs-sm)' }}>Changes apply straight away.</span><button className="btn" onClick={onClose}>Done</button></div>
      </section>
    </>
  )
}

/* ------------------------------------------------------------------ the roles */
function RoleEditor({ roles, profiles }: { roles: Role[]; profiles: Profile[] }) {
  const ownerOnly = useOwnerOnly()
  const admin = useUserAdmin()
  const [sel, setSel] = useState<string>(roles[0]?.id ?? '')
  const role = roles.find(r => r.id === sel) ?? roles[0]
  const [draft, setDraft] = useState<{ name?: string; description?: string }>({})
  useEffect(() => { setDraft({}) }, [sel])
  const users = (id: string) => profiles.filter(p => p.role_id === id).length
  const save = (patch: Partial<Role>) => role && admin.updateRole(role.id, patch).catch(e => toast(e.message))

  async function add(copy?: Role) {
    const v = await ask({ title: copy ? `Copy ${copy.name}` : 'New role', ok: 'Create', fields: [{ name: 'name', label: 'Name', value: copy ? `${copy.name} copy` : '', required: true }] })
    if (!v) return
    try { setSel(await admin.addRole(v.name.trim(), copy)) } catch (e) { toast((e as Error).message) }
  }
  async function remove() {
    if (!role) return
    const n = users(role.id)
    if (n) { toast(`${n} ${n === 1 ? 'person has' : 'people have'} this role. Move them to another first.`); return }
    if (await ask({ title: `Delete the ${role.name} role?`, ok: 'Delete', fields: [] })) { admin.removeRole(role.id).catch(e => toast(e.message)); setSel(roles.find(r => r.id !== role.id)?.id ?? '') }
  }

  return (
    <div className="roles">
      <nav className="rolelist" aria-label="Roles">
        {roles.map(r => (
          <button key={r.id} className={r.id === role?.id ? 'on' : ''} aria-current={r.id === role?.id} onClick={() => setSel(r.id)}>
            <b>{r.name}</b><small>{users(r.id)} {users(r.id) === 1 ? 'user' : 'users'} · {r.pages.length} pages</small>
          </button>
        ))}
        <button className="addrole" onClick={() => add()}>+ New role</button>
      </nav>
      {role && (
        <section className="card roleform" aria-label={role.name}>
          <div className="two">
            <label className="field"><span>Name</span>
              <input value={draft.name ?? role.name} onChange={e => setDraft(d => ({ ...d, name: e.target.value }))} onBlur={() => { if (draft.name?.trim() && draft.name !== role.name) save({ name: draft.name.trim() }) }} /></label>
            <label className="field"><span>Description</span>
              <input value={draft.description ?? role.description} onChange={e => setDraft(d => ({ ...d, description: e.target.value }))} onBlur={() => { if (draft.description !== undefined && draft.description !== role.description) save({ description: draft.description.trim() }) }} /></label>
          </div>
          <h3 className="psec">Powers</h3>
          {POWERS.map(p => (
            <label key={p.id} className="perm" title={ownerOnly(p.id) ? 'Only an owner can change this.' : undefined}>
              <input type="checkbox" checked={role.powers.includes(p.id)} disabled={ownerOnly(p.id)} onChange={e => save({ powers: e.target.checked ? [...role.powers, p.id] : role.powers.filter(x => x !== p.id) })} />
              <span><b>{p.name}</b><small>{p.detail}</small></span>
            </label>
          ))}
          <h3 className="psec">Pages</h3>
          <div className="permgrid">
            {ALL_PAGES.map(g => (
              <fieldset key={g.group} className="permgroup">
                <legend>{g.group}</legend>
                {g.pages.map(pg => (
                  <label key={pg.path} className="perm compact">
                    <input type="checkbox" checked={role.pages.includes(pg.path)} onChange={e => save({ pages: e.target.checked ? [...role.pages, pg.path] : role.pages.filter(x => x !== pg.path) })} />
                    <span><b>{pg.name}</b></span>
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
          <div className="rolefoot">
            <button className="btn mini ghost" onClick={() => add(role)}>Duplicate</button>
            <span style={{ flex: 1 }} />
            <button className="btn mini danger" onClick={remove}>Delete role</button>
          </div>
        </section>
      )}
    </div>
  )
}
