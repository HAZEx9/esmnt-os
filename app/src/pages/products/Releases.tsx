// ESMNT OS · built on Quasar by Haze
import { useState } from 'react'
import { useMe } from '../../lib/auth'
import { useProductAdmin, useReleases } from '../../data/products'
import { KIND_NAMES, type Release } from '../../domain/products'
import { todayYmd } from '../../domain/dates'
import { ask } from '../../components/Ask'
import { toast } from '../../components/Toast'
import { Empty, PHead, Pill, ProductPick, ProductTag, dateText, useNames } from './parts'

const STATE: Record<Release['status'], string> = { planned: 'Planned', investigating: 'Investigating', monitoring: 'Monitoring', done: 'Resolved' }

/* Products › Releases & status. Every version shipped, every incident and planned maintenance,
   per product, newest first. Open incidents show on the Portfolio until they are resolved. */
export function Releases({ productId, embedded }: { productId?: string; embedded?: boolean }) {
  const me = useMe()
  const names = useNames()
  const all = useReleases().data ?? []
  const admin = useProductAdmin()
  const [pick, setPick] = useState('')
  const [kind, setKind] = useState<'' | Release['kind']>('')
  const pid = productId ?? pick
  const list = all.filter(r => (!pid || r.product_id === pid) && (!kind || r.kind === kind))
  const oops = (e: unknown) => toast((e as Error).message)

  async function add(k: Release['kind']) {
    const v = await ask({
      title: k === 'release' ? 'Log a release' : k === 'incident' ? 'Report an incident' : 'Plan maintenance', ok: 'Save',
      fields: [
        { name: 'product_id', label: 'Product', type: 'select', value: pid, options: names.products.map(p => ({ value: p.id, label: p.name })) },
        ...(k === 'release' ? [{ name: 'version', label: 'Version', placeholder: '2.4.0', pair: true }] : [{ name: 'severity', label: 'Severity', type: 'select' as const, pair: true, options: [{ value: 'minor', label: 'Minor' }, { value: 'major', label: 'Major' }, { value: 'critical', label: 'Critical' }] }]),
        { name: 'happened_on', label: 'Date', type: 'date', value: todayYmd(), pair: true },
        { name: 'title', label: 'Title', required: true },
        { name: 'notes', label: k === 'release' ? 'What changed' : 'What happened and what we are doing', type: 'textarea' },
      ],
    })
    if (!v) return
    await admin.add<Release>('releases', {
      ...v, kind: k, severity: k === 'release' ? null : (v.severity as Release['severity']), version: v.version ?? '',
      status: k === 'incident' ? 'investigating' : k === 'maintenance' ? 'planned' : 'done', created_by: me.person?.id ?? null,
    }).then(() => toast('Saved')).catch(oops)
  }

  return (
    <div className={embedded ? '' : 'page wide'}>
      <PHead title="Releases & status" count={list.length} sub="Versions shipped, incidents and maintenance, per product." embedded={embedded}>
        {!productId && <ProductPick value={pick} onChange={setPick} />}
        <div className="crmseg" role="group" aria-label="Kind">
          {(['', 'release', 'incident', 'maintenance'] as const).map(k => <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{k ? KIND_NAMES[k] : 'All'}</button>)}
        </div>
        {me.can.productAdmin && <>
          <button className="btn ghost" onClick={() => add('incident')}>Report incident</button>
          <button className="btn" onClick={() => add('release')}>Log release</button>
        </>}
      </PHead>
      {list.length ? (
        <ol className="prtime">
          {list.map(r => (
            <li key={r.id} className={r.kind}>
              <time>{dateText(r.happened_on)}</time>
              <span className="rail"><i /></span>
              <div className="body">
                <div className="top">
                  {!pid && <ProductTag p={names.product(r.product_id)} />}
                  <b>{r.version && <span className="pmono">v{r.version} </span>}{r.title}</b>
                  <Pill tone={r.kind === 'incident' ? (r.status === 'done' ? 'good' : 'bad') : r.kind === 'maintenance' ? 'warn' : 'good'}>{r.kind === 'release' ? 'Release' : `${KIND_NAMES[r.kind]} · ${STATE[r.status]}`}</Pill>
                  {r.severity && <Pill>{r.severity}</Pill>}
                  {me.can.productAdmin && r.kind !== 'release' && r.status !== 'done' && (
                    <select className="input" value={r.status} aria-label="Incident state" onChange={e => admin.change<Release>('releases', r.id, { status: e.target.value as Release['status'] }).catch(oops)}>
                      {(r.kind === 'incident' ? ['investigating', 'monitoring', 'done'] : ['planned', 'done']).map(s => <option key={s} value={s}>{STATE[s as Release['status']]}</option>)}
                    </select>
                  )}
                </div>
                {r.notes && <p>{r.notes}</p>}
              </div>
            </li>
          ))}
        </ol>
      ) : <Empty>Nothing logged yet.</Empty>}
    </div>
  )
}
