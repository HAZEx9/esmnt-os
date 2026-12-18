// Quasar · designed and built by Haze
import { useEffect, useRef, useState, type FormEvent } from 'react'

/* ask({...}) shows a small form and resolves with the values on OK, or null on cancel.
   It replaces window.prompt, which asks one thing at a time and is blocked in some frames. */
export interface AskField {
  name: string
  label: string
  type?: 'text' | 'textarea' | 'date' | 'time' | 'datetime-local' | 'number' | 'select' | 'password' | 'email'
  value?: string
  options?: { value: string; label: string }[]
  required?: boolean
  min?: string; max?: string; step?: string; placeholder?: string
  /** sits beside the next/previous field marked pair */
  pair?: boolean
}
export interface AskOptions {
  title: string
  intro?: string
  ok?: string
  fields: AskField[]
  validate?: (v: Record<string, string>) => string
}
type Pending = { opts: AskOptions; resolve: (v: Record<string, string> | null) => void }
let open: ((p: Pending) => void) | null = null

export function ask(opts: AskOptions): Promise<Record<string, string> | null> {
  return new Promise(resolve => { if (open) open({ opts, resolve }); else resolve(null) })
}

export function AskHost() {
  const [p, setP] = useState<Pending | null>(null)
  const [vals, setVals] = useState<Record<string, string>>({})
  const [err, setErr] = useState('')
  const first = useRef<HTMLElement | null>(null)

  useEffect(() => {
    open = next => {
      setP(prev => { prev?.resolve(null); return next })
      setVals(Object.fromEntries(next.opts.fields.map(f => [f.name, f.value ?? (f.type === 'select' ? f.options?.[0]?.value ?? '' : '')])))
      setErr('')
    }
    return () => { open = null }
  }, [])
  useEffect(() => { if (p) setTimeout(() => first.current?.focus(), 0) }, [p])

  if (!p) return null
  const close = (v: Record<string, string> | null) => { p.resolve(v); setP(null) }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const v: Record<string, string> = {}
    for (const f of p.opts.fields) v[f.name] = f.type === 'select' ? vals[f.name] : (vals[f.name] ?? '').trim()
    const missing = p.opts.fields.find(f => f.required && !v[f.name])
    const msg = missing ? `Please fill in: ${missing.label}` : p.opts.validate?.(v) ?? ''
    if (msg) { setErr(msg); return }
    close(v)
  }

  const rows: AskField[][] = []
  for (const f of p.opts.fields) {
    const last = rows[rows.length - 1]
    if (f.pair && last && last.length === 1 && last[0].pair) last.push(f); else rows.push([f])
  }
  let firstSet = false
  const input = (f: AskField) => {
    const ref = (el: HTMLElement | null) => { if (el && !firstSet) { first.current = el; firstSet = true } }
    const common = { name: f.name, value: vals[f.name] ?? '', onChange: (e: { target: { value: string } }) => setVals(s => ({ ...s, [f.name]: e.target.value })) }
    if (f.type === 'select') return <select ref={ref} {...common}>{f.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
    if (f.type === 'textarea') return <textarea ref={ref} rows={3} {...common} />
    return <input ref={ref} type={f.type ?? 'text'} min={f.min} max={f.max} step={f.step} placeholder={f.placeholder} {...common} />
  }

  return (
    <div className="ask" onKeyDown={e => { if (e.key === 'Escape') close(null) }}>
      <div className="askscrim" onClick={() => close(null)} />
      <form className="askcard" role="dialog" aria-modal="true" aria-label={p.opts.title} onSubmit={submit} noValidate>
        <div className="askhead"><h2>{p.opts.title}</h2><button type="button" className="close" aria-label="Close" onClick={() => close(null)}>✕</button></div>
        <div className="askbody">
          {p.opts.intro && <p className="askintro">{p.opts.intro}</p>}
          {rows.map((r, i) => (
            <div key={i} className={r.length > 1 ? 'askpair' : undefined}>
              {r.map(f => <label key={f.name} className="field"><span>{f.label}{f.required ? '' : ' (optional)'}</span>{input(f)}</label>)}
            </div>
          ))}
          {err && <p className="askerr" role="alert">{err}</p>}
        </div>
        <div className="askfoot">
          <button type="button" className="btn ghost" onClick={() => close(null)}>Cancel</button>
          <button type="submit" className="btn">{p.opts.ok ?? 'OK'}</button>
        </div>
      </form>
    </div>
  )
}
