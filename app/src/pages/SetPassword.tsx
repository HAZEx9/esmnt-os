// Quasar · designed and built by Haze
import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useMe } from '../lib/auth'
import hero from '../assets/esmnt-ground.jpg'
import '../styles/login.css'

/* Shown instead of the app when a login was given a password by someone else (made or reset
   in HR, or seeded): the person picks their own before they can do anything. */
export function SetPassword({ onDone }: { onDone: () => void }) {
  const me = useMe()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (pw.length < 12) { setErr('Use at least 12 characters.'); return }
    if (pw !== pw2) { setErr('The two do not match.'); return }
    setBusy(true); setErr('')
    const { error } = await supabase.auth.updateUser({ password: pw })
    if (error) { setBusy(false); setErr(`Could not set the password: ${error.message}`); return }
    const done = await supabase.rpc('password_changed')
    setBusy(false)
    if (done.error) { setErr(`Your password is set, but ESMNT OS could not note it: ${done.error.message}`); return }
    setPw(''); setPw2('')
    onDone()
  }

  return (
    <div className="signin">
      <div className="signart" aria-hidden="true">
        <img src={hero} alt="" />
        <p className="signquote">We don&rsquo;t do <span className="grad">average.</span></p>
      </div>
      <div className="signside">
        <form className="signcard" onSubmit={submit} noValidate>
          <div className="signbrand"><span><b>ESMNT OS</b><small>by ESMNT</small></span></div>
          <p className="signeyebrow">One more step</p>
          <h1 className="signh">Pick your <span className="grad">own password.</span></h1>
          <p className="signsub">Signed in as <b>{me.session?.user.email}</b> with a password someone else set. Choose a new one only you know.</p>
          <label className="field"><span>New password</span>
            <input type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} autoFocus /></label>
          <label className="field"><span>The same again</span>
            <input type="password" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} /></label>
          <button className="signgo" type="submit" disabled={busy}>Save password <span aria-hidden="true">&rarr;</span></button>
          <button type="button" className="signghost" onClick={() => me.signOut()}>Sign out</button>
          {err && <p className="signerr" role="alert">{err}</p>}
        </form>
        <p className="signfoot">ESMNT &middot; esmnt.com</p>
      </div>
    </div>
  )
}
