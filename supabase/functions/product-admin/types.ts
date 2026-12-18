// ESMNT OS · built on Quasar by Haze
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'

export type Action = 'health' | 'usage' | 'sync_users' | 'suspend_user' | 'restore_user' | 'reset_password' | 'pause_org' | 'resume_org'
/** what goes back to the browser; audit is written to the log and not sent */
export interface Reply { ok: boolean; message?: string; audit?: Record<string, unknown>; [k: string]: unknown }
export interface Ctx { esmnt: SupabaseClient; product: string }
export type Adapter = (action: Action, body: Record<string, unknown>, ctx: Ctx) => Promise<Reply>
