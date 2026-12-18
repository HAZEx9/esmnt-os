// Quasar · designed and built by Haze
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useMe } from '../lib/auth'
import { useLive } from './realtime'
import { optimistic } from '../lib/optimistic'
import type { AnnTag } from '../domain/constants'
import type { Attachment } from './annFiles'

export interface Announcement { id: string; title: string; body: string; tag: AnnTag; pinned: boolean; holiday_from: string | null; holiday_to: string | null; posted_by: string | null; created_at: string; attachments?: Attachment[] }
export interface Note { id: string; recipient: string; kind: string; title: string; body: string; goto: string; read: boolean; created_at: string }

export const annKey = ['announcements'] as const
export function useAnnouncements() {
  useLive(['announcements'], annKey)
  return useQuery({
    queryKey: annKey,
    queryFn: async (): Promise<Announcement[]> => {
      const { data, error } = await supabase.from('announcements').select('*')
      if (error) throw error
      return data as Announcement[]
    },
  })
}

export const notesKey = ['notifications'] as const
/* the database only hands back your own; asking for them by name says so here too */
export function useNotes(enabled = true) {
  const me = useMe()
  const pid = me.person?.id
  useLive(['notifications'], notesKey, enabled && !!pid)
  return useQuery({
    queryKey: notesKey,
    enabled: enabled && !!pid,
    queryFn: async (): Promise<Note[]> => {
      const { data, error } = await supabase.from('notifications').select('*').eq('recipient', pid!).order('created_at', { ascending: false }).limit(300)
      if (error) throw error
      return data as Note[]
    },
  })
}
export function useMarkRead() {
  const qc = useQueryClient()
  return async (ids: string[]) => {
    if (!ids.length) return
    const set = new Set(ids)
    await optimistic<Note[]>(qc, notesKey, l => l.map(n => (set.has(n.id) ? { ...n, read: true } : n)),
      async () => { const { error } = await supabase.from('notifications').update({ read: true }).in('id', ids); if (error) throw new Error(error.message) })
      .catch(() => { /* a read mark that does not stick is not worth an error: it shows unread again */ })
  }
}

/** send the same note to many people in one go */
export async function notifyMany(recipients: string[], kind: string, title: string, body: string, goto: string) {
  if (!recipients.length) return
  await supabase.from('notifications').insert(recipients.map(recipient => ({ recipient, kind, title, body, goto })))
}

/** one note to one person */
export async function notify(recipient: string, kind: string, title: string, body: string, goto: string) {
  await supabase.from('notifications').insert({ recipient, kind, title, body, goto })
}
