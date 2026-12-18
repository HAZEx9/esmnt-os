// Quasar · designed and built by Haze
import { useState } from 'react'
import { useMe } from '../../lib/auth'
import { canEditScripts, useScripts, useScriptsAdmin } from '../../data/scripts'
import { childrenOf, KIND_NAMES, nodeName, outline, roots, SECTIONS, type NodeKind, type PlayEntry, type Section, type TreeNode } from '../../domain/callTree'
import { toast } from '../../components/Toast'
import { ask } from '../../components/Ask'
import { PageSkeleton } from '../../components/Skeleton'
import '../../styles/recruit.css'
import '../../styles/sales.css'
import '../../styles/tree.css'

/* Sales › Scripts & rebuttals. The call tree agents follow from the Tree button in the top
   bar, and the written scripts, rebuttals and methods behind it. Everyone reads; owners and
   managers edit. The starter content shows as a draft until a manager adopts it. */
type Tab = 'tree' | Section
const run = (x: Promise<unknown>) => x.catch(e => toast((e as Error).message))

export function Scripts() {
  const me = useMe()
  const s = useScripts()
  const [tab, setTab] = useState<Tab>('tree')
  if (s.loading) return <PageSkeleton />
  const edit = canEditScripts(me)
  return (
    <div className="page wide scriptspage">
      <header className="page-head">
        <div><h1>Scripts &amp; rebuttals</h1><p>The call tree agents follow from the <b>Rebuttal Tree</b> button, and the scripts, rebuttals and methods behind it.</p></div>
      </header>
      <div className="segtabs" role="tablist" aria-label="Parts">
        {([['tree', 'Call tree'], ...SECTIONS.map(x => [x.id, x.name])] as [Tab, string][]).map(([id, name]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{name}</button>
        ))}
      </div>
      {tab === 'tree' ? <TreeEditor nodes={s.nodes} draft={s.draftTree} edit={edit} />
        : <Playbook section={tab} all={s.play} draft={s.draftPlay} edit={edit} />}
    </div>
  )
}

function DraftNote({ edit, what, adopt }: { edit: boolean; what: string; adopt: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false)
  return (
    <div className="draftnote">
      <b>Starter draft.</b>
      <span>These {what} are a starting point written for debt settlement and validation calls, with the FTC Telemarketing Sales Rule and the FDCPA in mind. They are not legal advice: have them reviewed, and fill in the [placeholders], before agents use them.</span>
      {edit && <button className="btn mini" disabled={busy} onClick={() => { setBusy(true); run(adopt().then(() => toast('Saved. You can edit it now.'))).finally(() => setBusy(false)) }}>Adopt and edit</button>}
    </div>
  )
}

/* ------------------------------------------------------------------ the tree */
function TreeEditor({ nodes, draft, edit }: { nodes: TreeNode[]; draft: boolean; edit: boolean }) {
  const admin = useScriptsAdmin()
  const tops = roots(nodes)
  const [rid, setRid] = useState<string | null>(null)
  const [sel, setSel] = useState<string | null>(null)
  const root = tops.find(r => r.id === rid) ?? tops[0]
  const rows = root ? outline(nodes, root.id) : []
  const picked = nodes.find(n => n.id === sel) ?? root
  const canWrite = edit && !draft

  async function newRoot() {
    const v = await ask({ title: 'New call type', ok: 'Add', fields: [{ name: 'title', label: 'Name', placeholder: 'e.g. Inbound callback', required: true }] })
    if (!v) return
    const id = await admin.addNode({ parent_id: null, kind: 'step', label: '', title: v.title.trim(), say: '', tip: '', goto_id: null, sort: Math.max(0, ...tops.map(t => t.sort)) + 1 })
    setRid(id); setSel(id)
  }

  return (
    <>
      {draft && <DraftNote edit={edit} what="call trees" adopt={admin.adoptTree} />}
      <div className="trroots">
        <div className="seg2" role="tablist" aria-label="Call type">
          {tops.map(r => <button key={r.id} role="tab" aria-selected={r.id === root?.id} className={r.id === root?.id ? 'on' : ''} onClick={() => { setRid(r.id); setSel(r.id) }}>{nodeName(r)}</button>)}
        </div>
        {canWrite && <button className="btn mini ghost" onClick={newRoot}>+ New call type</button>}
      </div>
      {!root ? <div className="clempty">No call tree yet.</div> : (
        <div className="treditor">
          <ol className="troutline" aria-label="Outline">
            {rows.map(({ n, depth }) => (
              <li key={n.id} style={{ ['--d' as string]: depth }}>
                <button className={`trrow k-${n.kind}${n.id === picked?.id ? ' on' : ''}`} onClick={() => setSel(n.id)}>
                  {n.kind !== 'step' && <i className={`tpkind k-${n.kind}`}>{KIND_NAMES[n.kind]}</i>}
                  <span>{depth ? n.label || nodeName(n) : nodeName(n)}</span>
                  {n.goto_id && <em title="Then goes to">→ {nodeName(nodes.find(x => x.id === n.goto_id) ?? n)}</em>}
                </button>
              </li>
            ))}
          </ol>
          {picked && <NodeForm key={picked.id} n={picked} nodes={nodes} canWrite={canWrite} onPick={setSel} />}
        </div>
      )}
    </>
  )
}

function NodeForm({ n, nodes, canWrite, onPick }: { n: TreeNode; nodes: TreeNode[]; canWrite: boolean; onPick: (id: string | null) => void }) {
  const admin = useScriptsAdmin()
  const [d, setD] = useState(n)
  const save = (k: keyof TreeNode) => { if (d[k] !== n[k]) run(admin.updateNode(n.id, { [k]: d[k] })) }
  const sibs = n.parent_id ? childrenOf(nodes, n.parent_id) : roots(nodes)
  const i = sibs.findIndex(x => x.id === n.id)
  const kids = childrenOf(nodes, n.id)

  async function addChild(kind: NodeKind) {
    const id = await admin.addNode({ parent_id: n.id, kind, label: kind === 'objection' ? 'New objection' : 'New branch', title: '', say: '', tip: '', goto_id: null,
      sort: Math.max(0, ...kids.map(k => k.sort)) + 1 })
    onPick(id)
  }
  async function remove() {
    const under = kids.length ? ' and everything under it' : ''
    const ok = await ask({ title: `Delete “${nodeName(n)}”${under}?`, ok: 'Delete', fields: [] })
    if (ok) { onPick(n.parent_id); run(admin.removeNode(n.id)) }
  }
  const ro = !canWrite
  return (
    <div className="trform card">
      {n.parent_id && (
        <label className="field"><span>Branch: what the caller says or chooses</span>
          <input value={d.label} readOnly={ro} onChange={e => setD({ ...d, label: e.target.value })} onBlur={() => save('label')} placeholder="e.g. “Will this hurt my credit?”" /></label>
      )}
      <div className="trpair">
        <label className="field"><span>Step name</span>
          <input value={d.title} readOnly={ro} onChange={e => setD({ ...d, title: e.target.value })} onBlur={() => save('title')} placeholder="Shown at the top of the panel" /></label>
        <label className="field"><span>Kind</span>
          <select value={d.kind} disabled={ro} onChange={e => { const kind = e.target.value as NodeKind; setD({ ...d, kind }); run(admin.updateNode(n.id, { kind })) }}>
            {(Object.keys(KIND_NAMES) as NodeKind[]).map(k => <option key={k} value={k}>{KIND_NAMES[k]}</option>)}
          </select></label>
      </div>
      <label className="field"><span>Agent says</span>
        <textarea rows={6} value={d.say} readOnly={ro} onChange={e => setD({ ...d, say: e.target.value })} onBlur={() => save('say')} /></label>
      <label className="field"><span>Note for the agent (not read out)</span>
        <textarea rows={3} value={d.tip} readOnly={ro} onChange={e => setD({ ...d, tip: e.target.value })} onBlur={() => save('tip')} placeholder="What to listen for, what to note, compliance reminders" /></label>
      <label className="field"><span>Then go to</span>
        <select value={d.goto_id ?? ''} disabled={ro} onChange={e => { const goto_id = e.target.value || null; setD({ ...d, goto_id }); run(admin.updateNode(n.id, { goto_id })) }}>
          <option value="">Its own branches (or end here)</option>
          {roots(nodes).map(r => (
            <optgroup key={r.id} label={nodeName(r)}>
              {outline(nodes, r.id).filter(x => x.n.id !== n.id && (x.n.title || !x.n.parent_id)).map(x => <option key={x.n.id} value={x.n.id}>{'  '.repeat(x.depth)}{nodeName(x.n)}</option>)}
            </optgroup>
          ))}
        </select></label>
      {canWrite && (
        <div className="trtools">
          <button className="btn mini" onClick={() => run(addChild('step'))}>+ Branch</button>
          <button className="btn mini ghost" onClick={() => run(addChild('objection'))}>+ Objection</button>
          <span className="spacer" />
          <button className="iconbtn" aria-label="Move up" disabled={i <= 0} onClick={() => run(admin.swapNodes(n, sibs[i - 1]))}>↑</button>
          <button className="iconbtn" aria-label="Move down" disabled={i < 0 || i >= sibs.length - 1} onClick={() => run(admin.swapNodes(n, sibs[i + 1]))}>↓</button>
          <button className="btn mini danger" onClick={remove}>Delete</button>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ scripts, rebuttals, methods */
function Playbook({ section, all, draft, edit }: { section: Section; all: PlayEntry[]; draft: boolean; edit: boolean }) {
  const admin = useScriptsAdmin()
  const [q, setQ] = useState('')
  const meta = SECTIONS.find(x => x.id === section)!
  const list = all.filter(p => p.section === section).sort((a, b) => a.sort - b.sort)
  const t = q.trim().toLowerCase()
  const shown = t ? list.filter(p => `${p.title} ${p.tags} ${p.body}`.toLowerCase().includes(t)) : list
  const canWrite = edit && !draft

  async function add() {
    const v = await ask({ title: `New ${meta.one}`, ok: 'Add', fields: [
      { name: 'title', label: 'Title', required: true },
      { name: 'body', label: 'Text', type: 'textarea' },
      { name: 'tags', label: 'Search words', placeholder: 'e.g. credit score, fees' },
    ] })
    if (v) run(admin.addEntry({ section, title: v.title.trim(), body: v.body ?? '', tags: v.tags ?? '', sort: Math.max(0, ...list.map(p => p.sort)) + 1 }))
  }

  return (
    <>
      {draft && <DraftNote edit={edit} what="scripts, rebuttals and methods" adopt={admin.adoptPlaybook} />}
      <div className="pbbar">
        <input className="input" type="search" placeholder={`Search ${meta.name.toLowerCase()}`} value={q} onChange={e => setQ(e.target.value)} aria-label={`Search ${meta.name}`} />
        {canWrite && <button className="btn" onClick={add}>+ New {meta.one}</button>}
      </div>
      {!shown.length ? <div className="clempty">{t ? 'Nothing matches.' : `No ${meta.name.toLowerCase()} yet.`}</div> : (
        <ul className="pblist">
          {shown.map((p, i) => <PlayCard key={p.id} p={p} canWrite={canWrite}
            up={!t && i > 0 ? shown[i - 1] : undefined} down={!t && i < shown.length - 1 ? shown[i + 1] : undefined} />)}
        </ul>
      )}
    </>
  )
}

function PlayCard({ p, canWrite, up, down }: { p: PlayEntry; canWrite: boolean; up?: PlayEntry; down?: PlayEntry }) {
  const admin = useScriptsAdmin()
  const [d, setD] = useState<PlayEntry | null>(null)
  const swap = (o: PlayEntry) => run(Promise.all([admin.updateEntry(p.id, { sort: o.sort }), admin.updateEntry(o.id, { sort: p.sort })]))
  if (d) return (
    <li className="pbcard card editing">
      <input className="input" value={d.title} onChange={e => setD({ ...d, title: e.target.value })} aria-label="Title" />
      <textarea className="input" rows={7} value={d.body} onChange={e => setD({ ...d, body: e.target.value })} aria-label="Text" />
      <input className="input" value={d.tags} onChange={e => setD({ ...d, tags: e.target.value })} placeholder="Search words" aria-label="Search words" />
      <div className="trtools">
        <button className="btn mini" disabled={!d.title.trim()} onClick={() => { run(admin.updateEntry(p.id, { title: d.title.trim(), body: d.body, tags: d.tags })); setD(null) }}>Save</button>
        <button className="btn mini ghost" onClick={() => setD(null)}>Cancel</button>
      </div>
    </li>
  )
  return (
    <li className="pbcard card">
      <div className="pbhead">
        <h3>{p.title}</h3>
        {canWrite && <>
          <button className="iconbtn" aria-label="Move up" disabled={!up} onClick={() => up && swap(up)}>↑</button>
          <button className="iconbtn" aria-label="Move down" disabled={!down} onClick={() => down && swap(down)}>↓</button>
          <button className="satbtn" onClick={() => setD(p)}>Edit</button>
          <button className="satbtn" onClick={async () => { if (await ask({ title: `Delete “${p.title}”?`, ok: 'Delete', fields: [] })) run(admin.removeEntry(p.id)) }}>Delete</button>
        </>}
      </div>
      <p className="pbbody">{p.body}</p>
      {p.tags && <p className="pbtags">{p.tags.split(',').map(x => x.trim()).filter(Boolean).map(x => <span key={x}>{x}</span>)}</p>}
    </li>
  )
}
