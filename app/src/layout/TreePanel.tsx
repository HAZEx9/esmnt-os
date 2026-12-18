// Quasar · designed and built by Haze
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router'
import { useMe } from '../lib/auth'
import { Icon } from '../components/Icon'
import { canEditScripts, seesTree, useScripts } from '../data/scripts'
import { childrenOf, fill, landing, nodeName, roots, KIND_NAMES, type TreeNode } from '../domain/callTree'
import '../styles/tree.css'

/* The Tree: the call script as a branching tree, in a panel over the right of the page, so an
   agent can follow it during a call without leaving the lead they have open. Where you are in
   it is kept for this tab, so moving between pages keeps your place. Number keys pick a branch,
   Backspace goes back a step, Esc closes.

   Side panels share the right edge: opening one announces itself with the 'quasar:sidepanel'
   event, and any other panel that hears a different id closes (a pinned panel stays, and the
   Tree sits beside it). */

const KEY = 'quasar:tree'
interface State { open: boolean; root: string | null; path: string[] }
const read = (): State => {
  try { return { open: false, root: null, path: [], ...JSON.parse(sessionStorage.getItem(KEY) ?? '{}') } } catch { return { open: false, root: null, path: [] } }
}
let state: State = read()
const subs = new Set<() => void>()
function set(patch: Partial<State>) {
  state = { ...state, ...patch }
  try { sessionStorage.setItem(KEY, JSON.stringify(state)) } catch { /* private mode */ }
  subs.forEach(f => f())
  if (patch.open) window.dispatchEvent(new CustomEvent('quasar:sidepanel', { detail: { id: 'tree' } }))
}
const useTree = () => useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb) }, () => state)

export function TreeButton() {
  const me = useMe()
  const s = useTree()
  if (!seesTree(me)) return null
  return (
    <button className={`treebtn${s.open ? ' on' : ''}`} aria-pressed={s.open} aria-controls="calltree"
      title={s.open ? 'Close the Rebuttal Tree (Esc)' : 'Open the Rebuttal Tree'} onClick={() => set({ open: !s.open })}>
      <Icon name="branch" /><span>Rebuttal Tree</span>
    </button>
  )
}

export function TreePanel() {
  const me = useMe()
  const s = useTree()
  const nav = useNavigate()
  const { nodes, play, draftTree, loading } = useScripts()
  const panel = useRef<HTMLElement>(null)
  const tops = roots(nodes)
  const root = tops.find(r => r.id === s.root) ?? tops[0]
  /* the path is the steps taken; drop anything that no longer exists (edited meanwhile) */
  const path = useMemo(() => {
    const ids = s.path.filter(id => nodes.some(n => n.id === id))
    return root && ids[0] === root.id ? ids : root ? [root.id] : []
  }, [s.path, nodes, root])
  const here = nodes.find(n => n.id === path[path.length - 1])
  const kids = here ? childrenOf(nodes, here.id) : []
  const branches = kids.filter(k => k.kind !== 'objection'), objections = kids.filter(k => k.kind === 'objection')
  const jump = here && !kids.length && here.goto_id ? nodes.find(n => n.id === here.goto_id) : undefined
  const choices = [...branches, ...objections]

  const go = (n: TreeNode) => { const to = landing(nodes, n); set({ path: [...path, to.id] }) }
  const back = () => path.length > 1 && set({ path: path.slice(0, -1) })
  const restart = (r = root) => r && set({ root: r.id, path: [r.id] })
  const close = () => set({ open: false })

  useEffect(() => {
    const other = (e: Event) => { const d = (e as CustomEvent).detail; if (d?.id !== 'tree' && !d?.pinned && state.open) set({ open: false }) }
    window.addEventListener('quasar:sidepanel', other)
    return () => window.removeEventListener('quasar:sidepanel', other)
  }, [])

  useEffect(() => {
    if (!s.open) return
    const on = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest?.('input, textarea, select, [contenteditable=true]')
      if (e.key === 'Escape') { close(); return }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return
      /* number keys only while the pointer or focus is on the panel, so they never fight the page */
      if (!panel.current?.matches(':hover, :focus-within')) return
      if (/^[1-9]$/.test(e.key)) { const c = choices[+e.key - 1]; if (c) { e.preventDefault(); go(c) } else if (jump && e.key === '1') go(jump) }
      else if (e.key === 'Backspace') { e.preventDefault(); back() }
    }
    document.addEventListener('keydown', on)
    return () => document.removeEventListener('keydown', on)
  })

  /* the agent's own name goes into the script; the rest stays as [placeholders] to say */
  const vals = { 'your name': me.person?.name?.split(' ')[0] }
  if (!s.open || !seesTree(me)) return null

  return (
    <aside className="treepanel" id="calltree" aria-label="Rebuttal Tree" ref={panel} tabIndex={-1}>
      <header className="tphead">
        <span className="tpicon"><Icon name="branch" /></span>
        <b>Rebuttal Tree</b>
        {draftTree && !loading && <span className="tpdraft" title="Starter content: a manager should review and adopt it in Sales › Scripts & rebuttals">Starter draft</span>}
        <button className="iconbtn" onClick={() => restart()} title="Start this call over" aria-label="Start over">↺</button>
        <button className="iconbtn" onClick={close} title="Close (Esc)" aria-label="Close the Rebuttal Tree">✕</button>
      </header>

      {tops.length > 1 && (
        <div className="seg2 tproots" role="tablist" aria-label="Call type">
          {tops.map(r => (
            <button key={r.id} role="tab" aria-selected={r.id === root?.id} className={r.id === root?.id ? 'on' : ''} onClick={() => restart(r)}>
              {nodeName(r).replace(/ call$/i, '')}
            </button>
          ))}
        </div>
      )}

      <div className="tpbody">
        {loading && <p className="muted">Loading…</p>}
        {!loading && !here && <p className="clempty">No call tree yet.{canEditScripts(me) && <> <button className="linkbtn" onClick={() => nav('/sales/scripts')}>Build one</button></>}</p>}

        {path.length > 1 && (
          <ol className="tptrail" aria-label="Steps so far">
            {path.slice(0, -1).map((id, i) => {
              const n = nodes.find(x => x.id === id)!
              return <li key={id + i}><button onClick={() => set({ path: path.slice(0, i + 1) })}>{nodeName(n)}</button></li>
            })}
          </ol>
        )}

        {here && (
          <section className={`tpnode k-${here.kind}`} key={here.id + path.length}>
            <div className="tpnhead">
              <h2>{nodeName(here)}</h2>
              {here.kind !== 'step' && <span className={`tpkind k-${here.kind}`}>{KIND_NAMES[here.kind]}</span>}
            </div>
            {here.say && <p className="tpsay">{fill(here.say, vals)}</p>}
            {here.tip && <p className="tptip"><Icon name="alert" />{here.tip}</p>}

            {branches.length > 0 && (
              <div className="tpchoices">
                <span className="tplabel">They say…</span>
                {branches.map((c, i) => (
                  <button key={c.id} className={`tpchoice k-${c.kind}`} onClick={() => go(c)}>
                    <kbd>{i + 1}</kbd><span>{c.label || nodeName(c)}</span><Icon name="chevron" />
                  </button>
                ))}
              </div>
            )}
            {objections.length > 0 && (
              <div className="tpchoices obj">
                <span className="tplabel">Objections</span>
                {objections.map((c, i) => (
                  <button key={c.id} className="tpchoice k-objection" onClick={() => go(c)}>
                    <kbd>{branches.length + i + 1}</kbd><span>{c.label || nodeName(c)}</span><Icon name="chevron" />
                  </button>
                ))}
              </div>
            )}
            {jump && (
              <button className="tpchoice next" onClick={() => go(jump)}>
                <kbd>1</kbd><span>Back to <b>{nodeName(jump)}</b></span><Icon name="chevron" />
              </button>
            )}
            {!kids.length && !jump && (
              <div className="tpend">
                <span>End of this branch.</span>
                <button className="btn mini ghost" onClick={() => restart()}>Start a new call</button>
              </div>
            )}
            {path.length > 1 && <button className="linkbtn tpback" onClick={back}>← Back a step</button>}
          </section>
        )}
      </div>

      <Rebuttals play={play.filter(p => p.section === 'rebuttal')} />

      {canEditScripts(me) && (
        <footer className="tpfoot"><button className="linkbtn" onClick={() => nav('/sales/scripts')}>Edit scripts and the tree</button></footer>
      )}
    </aside>
  )
}

/** quick rebuttals: search and read one without losing your place in the tree */
function Rebuttals({ play }: { play: { id: string; title: string; body: string; tags: string }[] }) {
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [shown, setShown] = useState(false)
  const t = q.trim().toLowerCase()
  const list = t ? play.filter(p => `${p.title} ${p.tags} ${p.body}`.toLowerCase().includes(t)) : play
  if (!play.length) return null
  return (
    <details className="tprebut" open={shown} onToggle={e => setShown((e.target as HTMLDetailsElement).open)}>
      <summary><Icon name="chevron" />Quick rebuttals <i>{play.length}</i></summary>
      <input className="input" type="search" placeholder="Search rebuttals" value={q} onChange={e => setQ(e.target.value)} aria-label="Search rebuttals" />
      <ul>
        {list.map(p => (
          <li key={p.id} className={openId === p.id ? 'open' : ''}>
            <button onClick={() => setOpenId(openId === p.id ? null : p.id)} aria-expanded={openId === p.id}>{p.title}</button>
            {openId === p.id && <p>{p.body}</p>}
          </li>
        ))}
        {!list.length && <li className="muted">Nothing matches.</li>}
      </ul>
    </details>
  )
}
