// ESMNT OS · built on Quasar by Haze
import { useMemo, useState } from 'react'
import { useMe } from '../../lib/auth'
import { useTeam, useTeamAdmin } from '../../data/products'
import { TEAM_ROLES, TEAM_ROLE_NAMES, type TeamRole } from '../../domain/products'
import { Avatar } from '../../components/Avatar'
import { toast } from '../../components/Toast'
import { Empty, PHead, useNames, type CSSVars } from './parts'

/* Teams: who works on which product. Being on a team opens that product and its sales pipeline
   to someone, even without the See products power. Run products changes teams; everyone else
   with See products can look. */
function useSet() {
  const me = useMe()
  const set = useTeamAdmin()
  return (product: string, person: string, role: TeamRole | null, label: string) =>
    set(product, person, role, me.person?.id ?? null).then(() => toast(label)).catch((e: Error) => toast(e.message))
}

/** every member of staff against every product: pick a role in a cell to put them on that team */
export function Teams() {
  const me = useMe()
  const names = useNames()
  const team = useTeam().data ?? []
  const set = useSet()
  const [q, setQ] = useState('')
  const [onlyOn, setOnlyOn] = useState(false)
  const canEdit = me.can.productAdmin
  const people = useMemo(() => me.people
    .filter(p => !q || `${p.name} ${p.alias ?? ''} ${p.title ?? ''}`.toLowerCase().includes(q.toLowerCase()))
    .filter(p => !onlyOn || team.some(t => t.person_id === p.id))
    .sort((a, b) => a.name.localeCompare(b.name)), [me.people, q, onlyOn, team])
  const roleOf = (product: string, person: string) => team.find(t => t.product_id === product && t.person_id === person)?.role ?? ''

  return (
    <div className="page wide">
      <PHead title="Teams" count={new Set(team.map(t => t.person_id)).size} sub="Who works on which product. Someone on a team can open that product and work its sales pipeline.">
        <input className="input" placeholder="Search staff" value={q} onChange={e => setQ(e.target.value)} aria-label="Search staff" />
        <label className="pcheck"><input type="checkbox" checked={onlyOn} onChange={e => setOnlyOn(e.target.checked)} /> Only people on a team</label>
      </PHead>
      {!canEdit && <p className="muted" style={{ marginTop: 0 }}>You can see the teams. Someone with Run products changes them.</p>}
      {people.length ? (
        <div className="pteamwrap">
          <table className="crmtable pteams">
            <thead>
              <tr>
                <th>Person</th>
                {names.products.map(p => <th key={p.id} style={{ '--pc': p.colour } as CSSVars}><span className="pteamhead"><i aria-hidden="true" />{p.name}</span></th>)}
              </tr>
            </thead>
            <tbody>
              {people.map(person => (
                <tr key={person.id}>
                  <td><span className="pteamwho"><Avatar id={person.id} name={person.name} size={26} /><span><b>{person.alias || person.name}</b><small className="muted">{person.title}</small></span></span></td>
                  {names.products.map(p => {
                    const role = roleOf(p.id, person.id)
                    return (
                      <td key={p.id} className={role ? 'on' : ''} style={{ '--pc': p.colour } as CSSVars}>
                        {canEdit ? (
                          <select className={`input pteamcell${role ? ' on' : ''}`} value={role} aria-label={`${person.name} on ${p.name}`}
                            onChange={e => {
                              const v = e.target.value as TeamRole | ''
                              void set(p.id, person.id, v || null, v ? `${person.alias || person.name} is ${TEAM_ROLE_NAMES[v].toLowerCase()} on ${p.name}` : `${person.alias || person.name} is off ${p.name}`)
                            }}>
                            <option value="">–</option>
                            {TEAM_ROLES.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                          </select>
                        ) : <span className={`pteamcell${role ? ' on' : ''}`}>{role ? TEAM_ROLE_NAMES[role] : '–'}</span>}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty>No one matches.</Empty>}
    </div>
  )
}

/** one product's team, on its own page */
export function ProductTeam({ productId }: { productId: string }) {
  const me = useMe()
  const names = useNames()
  const all = useTeam().data ?? []
  const team = all.filter(t => t.product_id === productId).sort((a, b) => TEAM_ROLES.findIndex(r => r.id === a.role) - TEAM_ROLES.findIndex(r => r.id === b.role))
  const set = useSet()
  const [adding, setAdding] = useState('')
  const canEdit = me.can.productAdmin
  const free = me.people.filter(p => !team.some(t => t.person_id === p.id)).sort((a, b) => a.name.localeCompare(b.name))
  const product = names.product(productId)?.name ?? productId

  return (
    <div>
      {canEdit && (
        <div className="crmbar">
          <select className="input" value={adding} onChange={e => setAdding(e.target.value)} aria-label="Add someone to the team">
            <option value="">Add someone to the team…</option>
            {free.map(p => <option key={p.id} value={p.id}>{p.alias || p.name}{p.title ? `, ${p.title}` : ''}</option>)}
          </select>
          <button className="btn" disabled={!adding} onClick={() => { void set(productId, adding, 'member', `${names.person(adding)} added to ${product}`); setAdding('') }}>Add</button>
        </div>
      )}
      {team.length ? (
        <ul className="pteamlist">
          {team.map(t => (
            <li key={t.person_id}>
              <Avatar id={t.person_id} name={names.person(t.person_id)} size={36} />
              <span className="who"><b>{names.person(t.person_id)}</b><small className="muted">{me.everyone.find(p => p.id === t.person_id)?.title}</small></span>
              {canEdit ? (
                <>
                  <select className="input" value={t.role} aria-label={`Role of ${names.person(t.person_id)}`} onChange={e => void set(productId, t.person_id, e.target.value as TeamRole, 'Role changed')}>
                    {TEAM_ROLES.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                  <button className="satbtn" onClick={() => void set(productId, t.person_id, null, `${names.person(t.person_id)} taken off ${product}`)}>Remove</button>
                </>
              ) : <span className="ppill">{TEAM_ROLE_NAMES[t.role]}</span>}
            </li>
          ))}
        </ul>
      ) : <Empty>No one is on this team yet.{canEdit ? ' Add people above.' : ''}</Empty>}
    </div>
  )
}
