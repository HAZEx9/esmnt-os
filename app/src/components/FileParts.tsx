// Quasar · designed and built by Haze
import { useState, type ReactNode } from 'react'
import { PATH } from '../domain/applicants'
import { toast } from './Toast'

/* The parts a person's file is built from, shared by the applicant file (HR › Recruitment) and
   the staff file (HR › People): the path along the top, the rows of details with their icons,
   private values shown as dots, and the titled sections of the Details tab. */

export type StepState = 'done' | 'now' | 'todo' | 'stop'

/** the hiring path along the top; each step done, current, still to come, or where it stopped */
export function PathBar({ states, stopTitle = 'Stopped here', label = 'Hiring path' }: { states: StepState[]; stopTitle?: string; label?: string }) {
  return (
    <ol className="stepper" aria-label={label}>
      {PATH.map((s, i) => {
        const state = states[i] ?? 'todo'
        return (
          <li key={s.id} className={state} aria-current={state === 'now' ? 'step' : undefined} title={state === 'todo' ? 'Not completed yet' : state === 'stop' ? stopTitle : undefined}>
            <span className="snum">{state === 'done' ? '✓' : state === 'stop' ? '✕' : i + 1}</span>
            <span className="sname">{s.name}</span>
          </li>
        )
      })}
    </ol>
  )
}

const ICONS: Record<string, ReactNode> = {
  id: <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M6 16c.8-1.5 5.2-1.5 6 0M14 10h4M14 13h3" /></>,
  person: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c1-4 13-4 14 0" /></>,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c3 3 3 14 0 17M12 3.5c-3 3-3 14 0 17" /></>,
  flag: <path d="M6 21V4m0 0h11l-2 4 2 4H6" />,
  book: <path d="M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h9" />,
  ring: <><circle cx="9" cy="14" r="5" /><circle cx="15" cy="14" r="5" /></>,
  cake: <path d="M4 20h16v-7H4zM4 15c2.7 1.5 5.3 1.5 8 0s5.3-1.5 8 0M12 13V9M12 6.5v-1" />,
  pin: <><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></>,
  phone: <><rect x="7" y="3" width="10" height="18" rx="2" /><path d="M11 18h2" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></>,
  horn: <path d="M4 10v4h3l6 4V6L7 10zM16 9.5a3.5 3.5 0 0 1 0 5M18.5 7a7 7 0 0 1 0 10" />,
  check: <><circle cx="12" cy="12" r="8.5" /><path d="m8.5 12.2 2.4 2.3 4.6-4.8" /></>,
  work: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 12h18" /></>,
  tree: <><rect x="9" y="3" width="6" height="5" rx="1" /><rect x="3" y="16" width="6" height="5" rx="1" /><rect x="15" y="16" width="6" height="5" rx="1" /><path d="M12 8v4M6 16v-2h12v2" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  star: <path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z" />,
  link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
}
export function Row({ icon, label, children }: { icon: keyof typeof ICONS; label: string; children: ReactNode }) {
  return (
    <div className="irow">
      <svg className="iico" viewBox="0 0 24 24" aria-hidden="true">{ICONS[icon]}</svg>
      <dt>{label}:</dt><dd>{children}</dd>
    </div>
  )
}

/* Private details stay hidden until asked for: shown as dots, with an eye to reveal and a
   button to copy without revealing. */
export function Masked({ value }: { value: string | null }) {
  const [show, setShow] = useState(false)
  if (!value?.trim()) return <span className="muted">-</span>
  return (
    <span className="masked">
      <code>{show ? value : '••••••••'}</code>
      <button className="iconbtn tiny" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide' : 'Show'} title={show ? 'Hide' : 'Show'}>
        <svg viewBox="0 0 24 24" aria-hidden="true">{show ? <path d="M3 3l18 18M10.6 6.1A9.7 9.7 0 0 1 21 12a12 12 0 0 1-2.4 3.2M6.6 6.6A12 12 0 0 0 3 12s3.5 6 9 6a8.6 8.6 0 0 0 4.4-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2" /> : <><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z" /><circle cx="12" cy="12" r="2.6" /></>}</svg>
      </button>
      <button className="iconbtn tiny" aria-label="Copy" title="Copy"
        onClick={() => navigator.clipboard.writeText(value).then(() => toast('Copied'), () => toast('Could not copy here'))}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></svg>
      </button>
    </span>
  )
}


export function DSection({ title, onEdit, children }: { title: string; onEdit?: () => void; children: ReactNode }) {
  return (
    <section className="dsec">
      <div className="dhead"><h3>{title}</h3>{onEdit && <button className="iconbtn" onClick={onEdit} aria-label={`Edit ${title}`} title="Edit">✎</button>}</div>
      <dl>{children}</dl>
    </section>
  )
}
export const KV = ({ k, v }: { k: string; v: ReactNode }) => <div className="kv"><dt>{k}</dt><dd>{v}</dd></div>
