// Quasar · designed and built by Haze
import { useMe } from '../lib/auth'
import { useFilings } from '../data/sales'
import { useTickets } from '../data/tickets'
import { useApplications } from '../data/recruitment'
import { useTimeCtx } from '../data/time'
import { pendingFor } from '../domain/time'
import { unreadBy, useHandles, useMessages, useMyChannels, useReads, useRequests } from '../data/comms'

/* What is waiting on you, by page, for the sidebar. The same rules as the pages that hold
   the queues (Approvals, Leave, Tickets, Recruitment, Chat, Requests), so a count always matches what you find there. */
export function useNavCounts(): Record<string, number> {
  const me = useMe()
  const filings = useFilings().data ?? []
  const tickets = useTickets().data ?? []
  const apps = useApplications().data ?? []
  const { ctx } = useTimeCtx()
  const msgs = useMessages().data ?? [], reads = useReads().data ?? [], reqs = useRequests().data ?? []
  const handles = useHandles()
  const mine = useMyChannels()
  const myId = me.person?.id
  if (!myId) return {}
  const managerOf = (id: string | null) => me.everyone.find(p => p.id === id)?.manager_id ?? null
  return {
    '/books/approvals': filings.filter(f => f.status === 'pending' && managerOf(f.filed_by) === myId).length,
    '/hr/leave': ctx && (me.can.supervise || me.people.some(p => p.manager_id === myId)) ? pendingFor(ctx, myId, me.can.supervise).length : 0,
    '/it/tickets': me.can.full ? tickets.filter(t => t.status === 'open').length : 0,
    '/comms/global': unreadBy(msgs, reads, myId, k => k === 'global').get('global') ?? 0,
    '/comms/chat': [...unreadBy(msgs, reads, myId, k => k !== 'global' && mine(k)).values()].reduce((a, b) => a + b, 0),
    '/comms/requests': reqs.filter(r => r.status === 'open' && r.created_by !== myId && handles(r.dept)).length,
    '/hr/recruitment': me.can.full ? apps.filter(a => a.stage === 'new').length : 0,   // new, not looked at yet
  }
}
