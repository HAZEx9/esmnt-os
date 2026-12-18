// Quasar · designed and built by Haze
import { useMe } from '../lib/auth'

/* Whose figures you are looking at. You always see your own; supervisors and payroll can
   look at anyone's. Renders nothing when there is only you. */
export function PersonPick({ value, onChange, label = 'Person' }: { value: string; onChange: (id: string) => void; label?: string }) {
  const me = useMe()
  if (!me.can.full) return null
  return (
    <label className="tpick"><span>{label}</span>
      <select value={value} onChange={e => onChange(e.target.value)}>
        {me.people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>
  )
}
