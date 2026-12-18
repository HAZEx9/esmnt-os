// ESMNT OS · built on Quasar by Haze
import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { twoStep } from '../lib/twoStep'
import { supabase } from '../lib/supabase'
import { useMe } from '../lib/auth'
import { BrandMark, EsmntOsLockup } from '../components/Brand'
import { BRAND } from '../brand/brand'
import { LoadingPage } from '../components/LoadingPage'
import { HOME } from '../layout/nav'
import '../styles/login.css'

/* The lockup's mark. Quasar's loading page covers the screen while the login page mounts, so a
   wrap-in played on mount would never be seen: the mark waits on the bare globe (qwait pauses it at
   its first frame) until the loading page starts to leave, then wraps in, and wraps in again every
   12 seconds while this page is open, so it stays alive. A new key replays it from the start. */
function useMarkRuns(every = 12000) {
  const [run, setRun] = useState(0)
  useEffect(() => {
    let wait = 0, again = 0
    const check = () => {
      if (document.querySelector('.loadpage:not(.gone)')) { wait = window.setTimeout(check, 100); return }
      setRun(1)
      again = window.setInterval(() => { if (!document.hidden) setRun(n => n + 1) }, every)
    }
    check()
    return () => { window.clearTimeout(wait); window.clearInterval(again) }
  }, [every])
  return run
}

export function Login() {
  const me = useMe()
  const markRun = useMarkRuns()
  const nav = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? HOME
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  /* two-step: the password was right, now the authenticator code */
  const [pending, setPending] = useState<{ pending: string; enrollmentId: string } | null>(null)
  const [code, setCode] = useState('')

  if (me.session && !me.loading && !me.unlinked) return <Navigate to={from} replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (pending) {
      if (!/^\d{6,8}$/.test(code.trim())) { setErr('Enter the 6-digit code from your authenticator app.'); return }
      setBusy(true); setErr('')
      const { error } = await twoStep.verifyCode(pending.pending, pending.enrollmentId, code.trim())
      setBusy(false)
      if (error) { setErr(error.message); if (/too long/i.test(error.message)) { setPending(null); setCode('') } return }
      setPending(null); setCode(''); setPassword('')
      nav(from, { replace: true })
      return
    }
    if (!email.trim() || !password) { setErr('Enter your email and password.'); return }
    setBusy(true); setErr('')
    /* the demo build signs in against its fake client; the real one may ask for a code */
    const { data, error } = import.meta.env.VITE_DEMO === 'true'
      ? { ...(await supabase.auth.signInWithPassword({ email: email.trim(), password })), data: { twoStep: null } }
      : await twoStep.signIn(email.trim(), password).then(r => ({ data: { twoStep: r.twoStep }, error: r.error }))
    setBusy(false)
    if (error) { setErr((error as Error & { status?: number }).status === 400 ? 'That email and password do not match.' : `Could not sign in: ${error.message}`); return }
    if (data.twoStep) { setPending(data.twoStep); return }
    setPassword('')
    nav(from, { replace: true })
  }

  if (me.loading) return <LoadingPage />

  let body
  if (me.session && me.unlinked) {
    body = (
      <>
        <p className="signeyebrow">Almost there</p>
        <h1 className="signh">You&rsquo;re not on the <span className="grad">staff list yet.</span></h1>
        <p className="signsub">Signed in as <b>{me.session.user.email}</b>, but this login is not linked to anyone in HR. Ask your supervisor to link it.</p>
        <button type="button" className="signghost" onClick={() => me.signOut()}>Sign out</button>
      </>
    )
  } else if (pending) {
    body = (
      <>
        <p className="signeyebrow">Two-step sign-in</p>
        <h1 className="signh">Enter your <span className="grad">code.</span></h1>
        <p className="signsub">Open your authenticator app and type the 6-digit code for {BRAND.product.name}.</p>
        <label className="field"><span>Code</span>
          <input inputMode="numeric" autoComplete="one-time-code" maxLength={8} placeholder="123456" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} autoFocus /></label>
        <button className="signgo" type="submit" disabled={busy}>Verify <span aria-hidden="true">&rarr;</span></button>
        <button type="button" className="signghost" onClick={() => { setPending(null); setCode(''); setErr('') }}>Back</button>
        <p className="signnote">Lost your phone? Ask an owner or user manager to reset your two-step sign-in.</p>
      </>
    )
  } else {
    body = (
      <>
        <p className="signeyebrow">ESMNT staff</p>
        <h1 className="signh">Welcome back to <span className="grad">ESMNT OS.</span></h1>
        <p className="signsub">Sign in to run the company and every product.</p>
        <label className="field"><span>Email</span>
          <input type="email" autoComplete="username" inputMode="email" placeholder={BRAND.company.emailPlaceholder} value={email} onChange={e => setEmail(e.target.value)} autoFocus /></label>
        <label className="field"><span>Password</span>
          <input type="password" autoComplete="current-password" placeholder="••••••••" value={password} onChange={e => setPassword(e.target.value)} /></label>
        <button className="signgo" type="submit" disabled={busy}>Sign in <span aria-hidden="true">&rarr;</span></button>
        <p className="signnote">No login yet? Whoever manages users at ESMNT sets one up for you.</p>
      </>
    )
  }

  return (
    <div className="signin sx">
      <div className="sxsky" aria-hidden="true">
        <span className="sxaur a1" /><span className="sxaur a2" /><span className="sxaur a3" />
        <span className="sxstars" /><span className="sxfloor" />
      </div>
      <div className="sxstage">
        <div className="sxhero" aria-hidden="true">
          <span className="sxring r1" /><span className="sxring r2" /><span className="sxring r3" />
          <BrandMark key={markRun} className={`sxstar${markRun ? '' : ' qwait'}`} play="intro" />
        </div>
        <EsmntOsLockup key={`l${markRun}`} className={`signlock sxlock${markRun ? '' : ' qwait'}`} symbol={false} play="intro" />
        <form className="signcard sxcard" onSubmit={submit} noValidate>
          {body}
          {err && <p className="signerr" role="alert">{err}</p>}
        </form>
        <p className="signfoot sxfoot">One console for the company and every product &middot; {BRAND.company.web}</p>
      </div>
    </div>
  )
}
