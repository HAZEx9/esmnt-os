// Quasar · designed and built by Haze
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useLive } from './realtime'
import { optimistic, tempId } from '../lib/optimistic'
import { TK_STATES, type Ticket, type TicketStatus } from '../domain/floor'

export const ticketsKey = ['tickets'] as const

/* A rep gets back only what they raised; whoever runs the floor gets everything. */
export function useTickets() {
  useLive(['tickets'], ticketsKey)
  return useQuery({
    queryKey: ticketsKey,
    queryFn: async (): Promise<Ticket[]> => {
      const { data, error } = await supabase.from('tickets').select('*').order('created_at', { ascending: false })
      if (error) throw error
      return data as Ticket[]
    },
  })
}

function fail(error: { message: string } | null) { if (error) throw new Error(error.message) }

export function useTicketAdmin() {
  const qc = useQueryClient()
  return {
    async raise(t: Pick<Ticket, 'created_by' | 'desk_id' | 'subject' | 'body' | 'priority'>) {
      const now = new Date().toISOString()
      await optimistic<Ticket[]>(qc, ticketsKey, l => [{ ...t, id: tempId(), status: 'open', created_at: now, updated_at: now }, ...l],
        async () => fail((await supabase.from('tickets').insert(t)).error))
    },
    async move(t: Ticket, status: TicketStatus, byName: string) {
      const now = new Date().toISOString()
      await optimistic<Ticket[]>(qc, ticketsKey, l => l.map(x => (x.id === t.id ? { ...x, status, updated_at: now } : x)),
        async () => fail((await supabase.from('tickets').update({ status, updated_at: now }).eq('id', t.id)).error))
      await supabase.from('notifications').insert({ recipient: t.created_by, kind: 'ticket', title: `Your ticket is ${TK_STATES[status]}`, body: `${t.subject} - ${byName}`, goto: '/it/tickets' })
    },
    async withdraw(t: Ticket) {
      await optimistic<Ticket[]>(qc, ticketsKey, l => l.filter(x => x.id !== t.id),
        async () => fail((await supabase.from('tickets').delete().eq('id', t.id)).error))
    },
  }
}
