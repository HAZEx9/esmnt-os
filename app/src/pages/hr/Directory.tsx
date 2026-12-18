// Quasar · designed and built by Haze
import { useMemo, useState, type DragEvent, type ReactElement } from 'react'
import { Avatar } from '../../components/Avatar'
import { useMe } from '../../lib/auth'
import { useAddPerson, useShifts, useUpdatePerson } from '../../data/people'
import { isSupervisor, type Person } from '../../domain/people'
import { toast } from '../../components/Toast'
import { useNavigate } from 'react-router'
import '../../styles/directory.css'

/* The org chart. Supervisors and payroll can drag a card onto another to change who that
   person reports to; everyone else sees it read-only. */
export function Directory() {
  const me = useMe()
  const shifts = useShifts().data ?? []
  const add = useAddPerson()
  const update = useUpdatePerson()
  const nav = useNavigate()
  const open = (id: string) => nav(`/hr/people/${id}`)
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const canEdit = me.can.full

  const kids = useMemo(() => {
    const m = new Map<string, Person[]>()
    for (const p of me.people) {
      const k = p.manager_id ?? ''
      m.set(k, [...(m.get(k) ?? []), p])
    }
    return m
  }, [me.people])

  /* would putting `id` under `target` create a loop? */
  const under = (id: string, ancestor: string) => {
    let p = me.everyone.find(x => x.id === id), guard = 0
    while (p?.manager_id && guard++ < 50) {
      if (p.manager_id === ancestor) return true
      p = me.everyone.find(x => x.id === p!.manager_id)
    }
    return false
  }
  const drop = (target: string | null) => (e: DragEvent) => {
    e.preventDefault(); setOver(null)
    const id = dragging; setDragging(null)
    if (!id || id === target || !canEdit) return
    if (target && under(target, id)) { toast('Someone cannot report to a person who reports to them.'); return }
    const p = me.everyone.find(x => x.id === id)
    if (p && p.manager_id !== target) {
      update.mutate({ id, patch: { manager_id: target } }, { onError: e => toast(e.message) })
    }
  }

  const shiftName = (p: Person) => {
    const s = shifts.find(x => x.id === p.shift_id) ?? shifts[0]
    return s ? `${s.name} · ${s.start_time}` : ''
  }
  const node = (p: Person) => (
    <div
      className={`node${over === p.id ? ' drop' : ''}${dragging === p.id ? ' drag' : ''}${p.id === me.person?.id ? ' me' : ''}`}
      draggable={canEdit}
      onDragStart={() => setDragging(p.id)}
      onDragEnd={() => { setDragging(null); setOver(null) }}
      onDragOver={e => { if (canEdit && dragging && dragging !== p.id) { e.preventDefault(); setOver(p.id) } }}
      onDragLeave={() => setOver(o => (o === p.id ? null : o))}
      onDrop={drop(p.id)}
      onClick={() => open(p.id)}
      onKeyDown={e => { if (e.key === 'Enter') open(p.id) }}
      tabIndex={0}
      role="button"
      aria-label={`${p.name}${p.title ? `, ${p.title}` : ''}`}
    >
      <Avatar id={p.id} name={p.name} size={34} className="av" />
      <b>{p.name}</b>
      {p.title && <small>{p.title}</small>}
      <em className="shiftbadge">{shiftName(p)}</em>
      {p.owner && <span className="tag">Owner</span>}
      {!p.owner && isSupervisor(me.people, p.id) && <span className="tag">Supervisor</span>}
    </div>
  )
  const branch = (mgr: string, seen: Set<string>): ReactElement | null => {
    const list = (kids.get(mgr) ?? []).filter(p => !seen.has(p.id))
    if (!list.length) return null
    return <ul>{list.map(p => { seen.add(p.id); return <li key={p.id}>{node(p)}{branch(p.id, seen)}</li> })}</ul>
  }
  const seen = new Set<string>()
  const tree = branch('', seen)
  const orphans = me.people.filter(p => !seen.has(p.id))

  async function addPerson() {
    let n = 'New person', i = 2
    while (me.people.some(p => p.name === n)) n = `New person ${i++}`
    add.mutate(n, { onSuccess: id => open(id), onError: e => toast(e.message) })
  }

  return (
    <div className="page wide">
      <div className="page-head">
        <div><h1>Directory</h1><p>{canEdit ? 'Drag a card onto another to change who they report to. Drop it on the top bar to put them at the top.' : 'Who is who, and who reports to whom.'}</p></div>
        {canEdit && <button className="btn" onClick={addPerson} disabled={add.isPending}>Add person</button>}
      </div>
      {canEdit && dragging && (
        <div className={`toprow${over === '' ? ' drop' : ''}`} onDragOver={e => { e.preventDefault(); setOver('') }} onDragLeave={() => setOver(null)} onDrop={drop(null)}>
          Top of the chart
        </div>
      )}
      <div className="chart">
        {tree}
        {orphans.length > 0 && <ul>{orphans.map(p => <li key={p.id}>{node(p)}</li>)}</ul>}
        {!me.people.length && <p className="muted">Nobody in the directory yet.</p>}
      </div>
    </div>
  )
}
