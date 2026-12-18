// Quasar · designed and built by Haze
import { useMe } from '../../lib/auth'
import { useSettings, useSettingsAdmin } from '../../data/settings'
import { GROUPS } from '../../layout/nav'
import { toast } from '../../components/Toast'
import '../../styles/admin.css'

/* Admin › Apps: hide the groups this site does not use. Nothing is deleted, and Admin itself
   can never be hidden - it is the way back here. It applies to everyone. */
export function Apps() {
  const me = useMe()
  const s = useSettings()
  const admin = useSettingsAdmin()
  const hidden = s.data?.hidden_groups ?? []
  const can = me.can.full
  function toggle(id: string, on: boolean) {
    const next = on ? hidden.filter(g => g !== id) : [...hidden, id]
    admin.set({ hidden_groups: next }).catch(e => toast(e.message))
  }
  return (
    <div className="page settings">
      <div className="page-head"><div><h1>Apps</h1><p>Hide what this site doesn't use. Nothing is deleted, and it applies to everyone.</p></div></div>
      <div className="setcard">
        <strong>Groups in the bar</strong>
        <p>{can ? 'Untick a group to take it out of the top bar.' : 'Whoever runs the floor decides which groups are shown.'}</p>
        {GROUPS.filter(g => g.id !== 'admin').map(g => (
          <label key={g.id} className="toggle">
            <input type="checkbox" checked={!hidden.includes(g.id)} disabled={!can || !s.data} onChange={e => toggle(g.id, e.target.checked)} />
            <span>{g.name}</span>
          </label>
        ))}
      </div>
    </div>
  )
}
