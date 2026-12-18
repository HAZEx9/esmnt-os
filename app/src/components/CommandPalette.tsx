// Quasar · designed and built by Haze
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Icon } from './Icon'

export interface PaletteItem { id: string; label: string; hint: string; icon: string; run: () => void }

/* Ctrl+K (⌘K on a Mac): type a few letters of any page, or its group, and press Enter.
   Arrow keys move, Esc closes. A combobox over a listbox, so screen readers follow along. */
export function CommandPalette({ open, onClose, items }: { open: boolean; onClose: () => void; items: PaletteItem[] }) {
  const [q, setQ] = useState('')
  const [at, setAt] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const shown = useMemo(() => rank(items, q), [items, q])

  useEffect(() => { if (open) { setQ(''); setAt(0); requestAnimationFrame(() => input.current?.focus()) } }, [open])
  useEffect(() => { setAt(0) }, [q])
  useEffect(() => { if (open && shown[at]) document.getElementById(`cmdk-${shown[at].id}`)?.scrollIntoView({ block: 'nearest' }) }, [at, shown, open])
  if (!open) return null

  const go = (it: PaletteItem) => { onClose(); it.run() }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAt(x => Math.min(x + 1, shown.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(x => Math.max(x - 1, 0)) }
    else if (e.key === 'Enter' && shown[at]) { e.preventDefault(); go(shown[at]) }
    else if (e.key === 'Escape') { e.preventDefault(); onClose() }
  }

  return (
    <div className="cmdk" role="dialog" aria-modal="true" aria-label="Go to">
      <div className="cmdkscrim" onClick={onClose} />
      <div className="cmdkcard">
        <div className="cmdkin">
          <Icon name="search" />
          <input ref={input} value={q} onChange={e => setQ(e.target.value)} onKeyDown={onKey}
            role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-autocomplete="list"
            aria-activedescendant={shown[at] ? `cmdk-${shown[at].id}` : undefined}
            placeholder="Go to a page, or switch the theme…" spellCheck={false} autoComplete="off" />
          <kbd>Esc</kbd>
        </div>
        <ul id="cmdk-list" role="listbox" className="cmdklist" aria-label="Results">
          {shown.length ? shown.map((it, n) => (
            <li key={it.id} id={`cmdk-${it.id}`} role="option" aria-selected={n === at} className={n === at ? 'on' : ''}
              onMouseMove={() => setAt(n)} onClick={() => go(it)}>
              <Icon name={it.icon} /><span>{it.label}</span><small>{it.hint}</small>
            </li>
          )) : <li className="cmdkempty">Nothing matches &ldquo;{q}&rdquo;.</li>}
        </ul>
        <div className="cmdkfoot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span></div>
      </div>
    </div>
  )
}

/* Best first: the name starts with it, a word in the name starts with it, the name or the
   group contains it, then the letters in order ("pyrl" finds Payroll). */
function rank(items: PaletteItem[], q: string) {
  const s = q.trim().toLowerCase()
  if (!s) return items
  const score = (it: PaletteItem) => {
    const l = it.label.toLowerCase()
    if (l.startsWith(s)) return 0
    if (l.split(/[^a-z0-9&]+/).some(w => w.startsWith(s))) return 1
    if (l.includes(s)) return 2
    if (it.hint.toLowerCase().includes(s)) return 3
    let k = 0
    for (const c of l) if (c === s[k]) k++
    return k === s.length ? 4 : -1
  }
  return items.map(it => [it, score(it)] as const).filter(([, v]) => v >= 0).sort((a, b) => a[1] - b[1]).map(([it]) => it)
}
