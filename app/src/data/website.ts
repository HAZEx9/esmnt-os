// Quasar · designed and built by Haze
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useLive } from './realtime'
import { optimistic } from '../lib/optimistic'

/* HR › Website inbox: every form on the Legacy website other than a job application (those go
   straight to HR › Recruitment). The API's public intake writes them; whoever runs the floor reads them. */

export type WebStatus = 'new' | 'handled' | 'spam'
export interface WebMessage {
  id: string; site: string; form: string
  name: string; email: string; phone: string; message: string
  data: Record<string, string>
  status: WebStatus; handled_by: string | null; handled_at: string | null; created_at: string
}

export const webKey = ['website-messages'] as const

export function useWebMessages() {
  useLive(['website_messages'], webKey)
  return useQuery({
    queryKey: webKey,
    queryFn: async (): Promise<WebMessage[]> => {
      const { data, error } = await supabase.from('website_messages').select('*').order('created_at', { ascending: false }).limit(500)
      if (error) throw error
      return (data as WebMessage[]).map(m => ({ ...m, data: m.data ?? {} }))
    },
  })
}

function fail(error: { message: string } | null) { if (error) throw new Error(error.message) }

export function useWebAdmin() {
  const qc = useQueryClient()
  return {
    async mark(m: WebMessage, status: WebStatus, by: string) {
      const patch = status === 'new'
        ? { status, handled_by: null, handled_at: null }
        : { status, handled_by: by, handled_at: new Date().toISOString() }
      await optimistic<WebMessage[]>(qc, webKey, l => l.map(x => (x.id === m.id ? { ...x, ...patch } : x)),
        async () => fail((await supabase.from('website_messages').update(patch).eq('id', m.id)).error))
    },
    async remove(m: WebMessage) {
      await optimistic<WebMessage[]>(qc, webKey, l => l.filter(x => x.id !== m.id),
        async () => fail((await supabase.from('website_messages').delete().eq('id', m.id)).error))
    },
  }
}
