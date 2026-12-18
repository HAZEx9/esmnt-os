// Quasar · designed and built by Haze
import { useEffect, useState } from 'react'
import { toast } from './Toast'
import '../styles/users.css'

/** what to hand the person once: their email and a temporary password */
export interface Creds { name: string; email: string; password: string; fresh: boolean }

/* Shown once after a login is made or its password reset: the only time anyone sees it. */
export function CredsCard({ c, onClose }: { c: Creds; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const text = `ESMNT OS: ${location.origin}\nEmail: ${c.email}\nTemporary password: ${c.password}\nYou will be asked to pick your own password when you sign in.`
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose])
  return (
    <div className="ask">
      {/* no click-away: the password is shown only here */}
      <div className="askscrim" />
      <div className="askcard" role="dialog" aria-modal="true" aria-label={`Sign-in details for ${c.name}`}>
        <div className="askhead"><h2>{c.fresh ? `${c.name} can sign in` : `New password for ${c.name}`}</h2><button type="button" className="close" aria-label="Close" onClick={onClose}>✕</button></div>
        <div className="askbody">
          <p className="askintro">Send {c.name.split(' ')[0]} these details. This is the only time the password is shown. It is temporary: they must pick their own the first time they sign in{c.fresh ? '' : ', and any device they were signed in on is signed out'}.</p>
          <dl className="creds">
            <dt>Email</dt><dd>{c.email}</dd>
            <dt>Temporary password</dt><dd><code>{c.password}</code></dd>
          </dl>
        </div>
        <div className="askfoot">
          <button type="button" className="btn ghost" onClick={() => navigator.clipboard.writeText(text).then(() => { setCopied(true); toast('Copied') }, () => toast('Could not copy. Select the text instead.'))}>{copied ? 'Copied' : 'Copy details'}</button>
          <button type="button" className="btn" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  )
}

