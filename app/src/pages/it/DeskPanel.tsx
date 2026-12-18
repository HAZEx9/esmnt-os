// Quasar · designed and built by Haze
import { useEffect, useState } from 'react'
import { useMe } from '../../lib/auth'
import { useDeskAdmin } from '../../data/desks'
import { LABEL, itemOf, keysFor, labelFor, nextStatus, stateOf, type Desk } from '../../domain/floor'
import { toast } from '../../components/Toast'
import { Workstation } from './Workstation'
import '../../styles/directory.css'   /* the side panel frame */

const oops = (e: Error) => toast(e.message)

/* One desk: who sits there, a status and asset tag for each piece of kit, and a note. */
export function DeskPanel({ desk, onClose }: { desk: Desk; onClose: () => void }) {
  const me = useMe()
  const admin = useDeskAdmin()
  const keys = keysFor(desk)
  const [flash, setFlash] = useState('')
  const s = stateOf(desk)

  function cycle(k: string, fromList: boolean) {
    admin.setStatus(desk, k, nextStatus(itemOf(desk, k).status)).catch(oops)
    if (fromList) { setFlash(k); setTimeout(() => setFlash(f => (f === k ? '' : f)), 450) }
  }

  return (
    <section className="panel deskpanel" role="dialog" aria-label={desk.name}>
      <div className="phead">
        <div className="titles">
          <h2>{desk.name}</h2>
          <select className="agent" aria-label="Who sits here" value={desk.agent_id ?? ''}
            onChange={e => admin.update(desk, { agent_id: e.target.value || null }).catch(oops)}>
            <option value="">Nobody assigned</option>
            {me.people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <span className={`badge s-${s}`}>{LABEL[s]}</span>
        <button className="close" aria-label="Close" onClick={onClose}>✕</button>
      </div>
      <div className="pscroll">
        <Workstation desk={desk} keys={keys} flash={flash} onCycle={k => cycle(k, false)} />
        <div className="items">
          {keys.map(k => {
            const it = itemOf(desk, k)
            return (
              <div key={k} className="row">
                <span className="rname">{labelFor(desk, k)}</span>
                <Saved className="serial" placeholder="Asset tag" value={it.serial} onSave={v => admin.setSerial(desk, k, v).catch(oops)} />
                <button className={`pill s-${it.status}`} onClick={() => cycle(k, true)}>{LABEL[it.status]}</button>
              </div>
            )
          })}
        </div>
        <label className="notes">
          <span>Notes</span>
          <Saved area className="" placeholder="Anything worth flagging about this desk" value={desk.note} onSave={v => admin.update(desk, { note: v }).catch(oops)} />
        </label>
      </div>
      <div className="pfoot">
        <button className="btn ghost" onClick={() => admin.allWorking(desk).catch(oops)}>Mark all working</button>
        <button className="btn" onClick={onClose}>Done</button>
      </div>
    </section>
  )
}

/* A field that keeps what you type to itself and writes it when you leave it, so a
   colleague's change arriving mid-word does not snatch the text from under you. */
function Saved({ value, onSave, area, ...rest }: { value: string; onSave: (v: string) => void; area?: boolean; className: string; placeholder: string }) {
  const [v, setV] = useState(value)
  const [focus, setFocus] = useState(false)
  useEffect(() => { if (!focus) setV(value) }, [value, focus])
  const props = {
    ...rest, value: v,
    onFocus: () => setFocus(true),
    onChange: (e: { target: { value: string } }) => setV(e.target.value),
    onBlur: () => { setFocus(false); if (v !== value) onSave(v) },
  }
  return area ? <textarea rows={2} {...props} /> : <input {...props} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
}
