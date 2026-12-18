// Quasar · designed and built by Haze
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import qrcode from 'qrcode-generator'
import { twoStep, type NewAuthenticator } from '../lib/twoStep'
import { useMe } from '../lib/auth'
import hero from '../assets/esmnt-ground.jpg'
import '../styles/login.css'

/* Two-step sign-in is required for every login. Shown instead of the app until this login has
   an authenticator app set up: scan the code (or type the key), then enter the first code. */
export function TwoStepSetup({ onDone }: { onDone: () => void }) {
  const me = useMe()
  const email = me.session?.user.email ?? ''
  const [setup, setSetup] = useState<NewAuthenticator | null>(null)
  /* Supabase: this login already has an authenticator, so only today's code is needed */
  const [askFactor, setAskFactor] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  /* Google only lets a fresh sign-in add an authenticator. A session from earlier (most people,
     the first morning) confirms the password here instead of signing out and back in. */
  const [needPassword, setNeedPassword] = useState(false)
  const [password, setPassword] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    twoStep.start()
      .then(s => {
        if (!live) return
        if (s.kind === 'code') setAskFactor(s.factorId); else setSetup(s)
        setNeedPassword(false); setErr('')
      })
      .catch((e: Error) => {
        if (!live) return
        if (/sign out and in|too old|expired/i.test(e.message)) setNeedPassword(true)
        else setErr(`Could not start two-step setup: ${e.message}`)
      })
    return () => { live = false }
  }, [attempt])

  async function confirm(e: FormEvent) {
    e.preventDefault()
    if (!password) { setErr('Enter your password.'); return }
    setBusy(true); setErr('')
    const { error } = await twoStep.signIn(email, password)
    setBusy(false)
    if (error) { setErr((error as Error & { status?: number }).status === 400 ? 'That password is not right.' : error.message); return }
    setPassword('')
    setAttempt(n => n + 1)
  }

  const uri = setup ? `otpauth://totp/${encodeURIComponent(`ESMNT OS:${email}`)}?secret=${setup.secret}&issuer=ESMNT%20OS&algorithm=${setup.algorithm}&digits=${setup.digits}&period=${setup.period}` : ''
  const qr = useMemo(() => {
    if (!uri) return null
    const q = qrcode(0, 'M'); q.addData(uri); q.make()
    const n = q.getModuleCount()
    let d = ''
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`
    return { n: n + 8, d }
  }, [uri])

  async function enterCode(e: FormEvent) {
    e.preventDefault()
    if (!askFactor) return
    if (!/^\d{6,8}$/.test(code.trim())) { setErr('Enter the 6-digit code from your authenticator app.'); return }
    setBusy(true); setErr('')
    const { error } = await twoStep.verifyCode(askFactor, askFactor, code.trim())
    setBusy(false)
    if (error) { setErr(error.message); return }
    onDone()
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!setup) return
    if (!/^\d{6,8}$/.test(code.trim())) { setErr('Enter the 6-digit code from your authenticator app.'); return }
    setBusy(true); setErr('')
    try {
      const counted = await twoStep.finish(setup.session, code.trim(), navigator.userAgent.includes('Mobile') ? 'Phone' : 'Authenticator app')
      setBusy(false)
      if (counted) onDone()
      else { await me.signOut() }   // the old sign-in has no second step: sign in again with a code
    } catch (e2) { setBusy(false); setErr((e2 as Error).message) }
  }

  return (
    <div className="signin">
      <div className="signart" aria-hidden="true">
        <img src={hero} alt="" />
        <p className="signquote">We don&rsquo;t do <span className="grad">average.</span></p>
      </div>
      <div className="signside">
        {askFactor ? (
        <form className="signcard" onSubmit={enterCode} noValidate>
          <div className="signbrand"><span><b>ESMNT OS</b><small>by ESMNT</small></span></div>
          <p className="signeyebrow">Two-step sign-in</p>
          <h1 className="signh">Enter your <span className="grad">code.</span></h1>
          <p className="signsub">Open your authenticator app and type the 6-digit code for ESMNT OS.</p>
          <label className="field"><span>Code from the app</span>
            <input inputMode="numeric" autoComplete="one-time-code" maxLength={8} placeholder="123456" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} autoFocus /></label>
          <button className="signgo" type="submit" disabled={busy}>Sign in <span aria-hidden="true">&rarr;</span></button>
          <button type="button" className="signghost" onClick={() => me.signOut()}>Sign out</button>
          {err && <p className="signerr" role="alert">{err}</p>}
        </form>
        ) : needPassword && !setup ? (
        <form className="signcard" onSubmit={confirm} noValidate>
          <div className="signbrand"><span><b>ESMNT OS</b><small>by ESMNT</small></span></div>
          <p className="signeyebrow">Required for every login</p>
          <h1 className="signh">Turn on <span className="grad">two-step sign-in.</span></h1>
          <p className="signsub">First, confirm it&rsquo;s you. Enter the password for <b>{email}</b>, then you&rsquo;ll scan a code with your authenticator app.</p>
          <label className="field"><span>Password</span>
            <input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} autoFocus /></label>
          <button className="signgo" type="submit" disabled={busy}>Continue <span aria-hidden="true">&rarr;</span></button>
          <button type="button" className="signghost" onClick={() => me.signOut()}>Sign out</button>
          {err && <p className="signerr" role="alert">{err}</p>}
        </form>
        ) : (
        <form className="signcard" onSubmit={submit} noValidate>
          <div className="signbrand"><span><b>ESMNT OS</b><small>by ESMNT</small></span></div>
          <p className="signeyebrow">Required for every login</p>
          <h1 className="signh">Turn on <span className="grad">two-step sign-in.</span></h1>
          <p className="signsub">Install an authenticator app on your phone (Google Authenticator or Microsoft Authenticator), scan this code with it, then type the 6-digit code it shows.</p>
          {!setup && !err && <p className="signnote">Preparing your code&hellip;</p>}
          {qr && (
            <svg className="twostep-qr" viewBox={`0 0 ${qr.n} ${qr.n}`} width="200" height="200" role="img" aria-label="QR code for your authenticator app" style={{ background: '#fff', borderRadius: 8, display: 'block', margin: '8px auto' }}>
              <path d={qr.d} fill="#000" />
            </svg>
          )}
          {setup && <p className="signnote">Can&rsquo;t scan? Enter this key in the app: <b style={{ userSelect: 'all', letterSpacing: 1 }}>{setup.secret.replace(/(.{4})/g, '$1 ').trim()}</b></p>}
          {setup && <label className="field"><span>Code from the app</span>
            <input inputMode="numeric" autoComplete="one-time-code" maxLength={8} placeholder="123456" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} autoFocus /></label>}
          <button className="signgo" type="submit" disabled={busy || !setup}>Turn on <span aria-hidden="true">&rarr;</span></button>
          <button type="button" className="signghost" onClick={() => me.signOut()}>Sign out</button>
          {err && <p className="signerr" role="alert">{err}</p>}
        </form>
        )}
        <p className="signfoot">Lost your phone later? An owner or user manager can reset your two-step from Users &amp; logins.</p>
      </div>
    </div>
  )
}
