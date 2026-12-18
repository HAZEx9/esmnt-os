// ESMNT OS · built on Quasar by Haze
/* Two-step sign-in, the same five calls on either backend, so the sign-in pages don't care:
     signIn      email + password. On Google Cloud an enrolled login gets a pending sign-in back
                 (finish it with verifyCode); on Supabase it gets a password-only session and the
                 two-step page asks for the code.
     verifyCode  finish a sign-in with the 6-digit code
     start       begin: either a new authenticator to scan, or (Supabase, already set up) a
                 request for the current code
     finish      the first code from a new authenticator; true when this sign-in now counts
     done        does this session count as two-step? */
import type { Session } from '@supabase/supabase-js'
import { BACKEND, supabase } from './supabase'
import { gcpAuth, signedInWithTwoStep } from './gcp'

export interface NewAuthenticator { kind: 'new'; secret: string; session: string; digits: number; period: number; algorithm: string }
export interface AskForCode { kind: 'code'; factorId: string }
export interface PendingSignIn { pending: string; enrollmentId: string }

interface TwoStep {
  signIn(email: string, password: string): Promise<{ twoStep: PendingSignIn | null; error: (Error & { status?: number }) | null }>
  verifyCode(pending: string, enrollmentId: string, code: string): Promise<{ error: Error | null }>
  start(): Promise<NewAuthenticator | AskForCode>
  finish(session: string, code: string, device: string): Promise<boolean>
  done(session: Pick<Session, 'access_token'> | null): boolean
}

/** what a Supabase access token says about this sign-in */
export function aalOf(token: string | undefined): string | undefined {
  try { return JSON.parse(atob(token!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).aal } catch { return undefined }
}

const gcp: TwoStep = {
  async signIn(email, password) {
    const { data, error } = await gcpAuth.signInWithPassword({ email, password })
    return { twoStep: data.twoStep, error: error as (Error & { status?: number }) | null }
  },
  verifyCode: (p, e, c) => gcpAuth.verifyCode(p, e, c),
  async start() { return { kind: 'new', ...(await gcpAuth.startTwoStep()) } },
  finish: (s, c, d) => gcpAuth.finishTwoStep(s, c, d),
  done: () => signedInWithTwoStep(),
}

const supa: TwoStep = {
  async signIn(email, password) {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { twoStep: null, error: error as (Error & { status?: number }) | null }
  },
  async verifyCode(factorId, _e, code) {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code })
    return { error: error ? new Error(friendly(error.message)) : null }
  },
  async start() {
    const { data, error } = await supabase.auth.mfa.listFactors()
    if (error) throw new Error(error.message)
    const ready = data.totp.find(f => f.status === 'verified')
    if (ready) return { kind: 'code', factorId: ready.id }
    // a half-finished setup from before would block a new one: clear it first
    for (const f of data.all.filter(f => f.factor_type === 'totp' && f.status !== 'verified')) await supabase.auth.mfa.unenroll({ factorId: f.id })
    const made = await supabase.auth.mfa.enroll({ factorType: 'totp', issuer: 'ESMNT OS', friendlyName: `Authenticator ${new Date().toISOString().slice(0, 16)}` })
    if (made.error) throw new Error(made.error.message)
    return { kind: 'new', secret: made.data.totp.secret, session: made.data.id, digits: 6, period: 30, algorithm: 'SHA1' }
  },
  async finish(factorId, code) {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code })
    if (error) throw new Error(friendly(error.message))
    return true
  },
  done: s => aalOf(s?.access_token) === 'aal2',
}

function friendly(m: string) {
  return /invalid|code/i.test(m) ? 'That code is not right. Use the newest code in your authenticator app.' : m
}

export const twoStep: TwoStep = BACKEND === 'supabase' ? supa : gcp
