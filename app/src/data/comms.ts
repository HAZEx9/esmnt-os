// Quasar · designed and built by Haze
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useMe } from '../lib/auth'
import { useLive } from './realtime'
import { optimistic } from '../lib/optimistic'
import { notify, notifyMany } from './notices'
import { DEPTS, groupKey, kindOf, teamChannels, type Dept, type Group, type ReqStatus, REQ_STATES } from '../domain/comms'
import { canFilePay, isSupervisor } from '../domain/people'

export interface Message { id: string; channel: string; author: string | null; body: string; created_at: string; edited_at: string | null; deleted: boolean }
export interface ReadMark { person_id: string; channel: string; read_at: string }
export interface Request {
  id: string; created_by: string; dept: Dept; subject: string; body: string; priority: 'normal' | 'high'; status: ReqStatus
  assignee: string | null; created_at: string; updated_at: string
}
export interface Reply { id: string; request_id: string; author: string | null; body: string; created_at: string }

const K = {
  groups: ['chat_groups'] as const,
  messages: ['chat_messages'] as const,
  reads: ['chat_reads'] as const,
  requests: ['requests'] as const,
  replies: (id: string) => ['request_replies', id] as const,
}
export const commsKeys = K
function fail(error: { message: string } | null) { if (error) throw new Error(error.message) }

/* Every message you may read, newest last. The database only returns your channels. */
export function useMessages() {
  useLive(['chat_messages'], K.messages)
  return useQuery({
    queryKey: K.messages,
    queryFn: async (): Promise<Message[]> => {
      const { data, error } = await supabase.from('chat_messages').select('*').order('created_at', { ascending: false }).limit(2000)
      if (error) throw error
      return (data as Message[]).reverse()
    },
  })
}
export function useReads() {
  useLive(['chat_reads'], K.reads)
  return useQuery({
    queryKey: K.reads,
    queryFn: async (): Promise<ReadMark[]> => {
      const { data, error } = await supabase.from('chat_reads').select('*')
      if (error) throw error
      return data as ReadMark[]
    },
  })
}

/* the groups you are in */
export function useGroups() {
  const me = useMe()
  const pid = me.person?.id ?? ''
  useLive(['chat_groups'], K.groups)
  return useQuery({
    queryKey: K.groups,
    queryFn: async (): Promise<Group[]> => {
      const { data, error } = await supabase.from('chat_groups').select('*').order('created_at')
      if (error) throw error
      return (data as Group[]).filter(g => g.members.includes(pid))
    },
  })
}

/** every channel this person is in, for counting what is unread */
export function useMyChannels() {
  const me = useMe()
  const groups = useGroups().data ?? []
  const pid = me.person?.id ?? ''
  return (key: string) => {
    const k = kindOf(key)
    if (k === 'global') return true
    if (k === 'dm') return key.slice(3).split(':').includes(pid)
    if (k === 'group') return groups.some(g => groupKey(g.id) === key)
    return teamChannels(me.people, pid, me.can.full).some(t => t.key === key)
  }
}

/** unread messages per channel, for me: newer than my read mark and not mine, in channels I am in */
export function unreadBy(messages: Message[], reads: ReadMark[], me: string, mine: (key: string) => boolean = () => true) {
  const mark = new Map(reads.filter(r => r.person_id === me).map(r => [r.channel, r.read_at]))
  const out = new Map<string, number>()
  for (const m of messages) {
    if (m.author === me || m.deleted || !mine(m.channel)) continue
    const at = mark.get(m.channel)
    if (!at || m.created_at > at) out.set(m.channel, (out.get(m.channel) ?? 0) + 1)
  }
  return out
}

export function useChat() {
  const qc = useQueryClient()
  const me = useMe()
  const by = me.person?.id ?? null
  return {
    async send(channel: string, body: string) {
      const row = { id: crypto.randomUUID(), channel, author: by, body, created_at: new Date().toISOString(), edited_at: null, deleted: false }
      await optimistic<Message[]>(qc, K.messages, l => [...l, row], async () => fail((await supabase.from('chat_messages').insert(row)).error))
    },
    async edit(m: Message, body: string) {
      const edited_at = new Date().toISOString()
      await optimistic<Message[]>(qc, K.messages, l => l.map(x => (x.id === m.id ? { ...x, body, edited_at } : x)),
        async () => fail((await supabase.from('chat_messages').update({ body, edited_at }).eq('id', m.id)).error))
    },
    /** taking a message back leaves a marker, so the replies after it still make sense */
    async unsend(m: Message) {
      await optimistic<Message[]>(qc, K.messages, l => l.map(x => (x.id === m.id ? { ...x, deleted: true } : x)),
        async () => fail((await supabase.from('chat_messages').update({ deleted: true }).eq('id', m.id)).error))
    },
    async startGroup(name: string, members: string[]) {
      const row = { id: crypto.randomUUID(), name, members: [...new Set([by!, ...members])], created_by: by, created_at: new Date().toISOString() }
      await optimistic<Group[]>(qc, K.groups, l => [...l, row], async () => fail((await supabase.from('chat_groups').insert(row)).error))
      return row.id
    },
    async addToGroup(g: Group, people: string[]) {
      const members = [...new Set([...g.members, ...people])]
      await optimistic<Group[]>(qc, K.groups, l => l.map(x => (x.id === g.id ? { ...x, members } : x)),
        async () => fail((await supabase.from('chat_groups').update({ members }).eq('id', g.id)).error))
    },
    async renameGroup(g: Group, name: string) {
      await optimistic<Group[]>(qc, K.groups, l => l.map(x => (x.id === g.id ? { ...x, name } : x)),
        async () => fail((await supabase.from('chat_groups').update({ name }).eq('id', g.id)).error))
    },
    /** anyone can leave a group they are in; Global has no way out */
    async leaveGroup(g: Group) {
      await optimistic<Group[]>(qc, K.groups, l => l.filter(x => x.id !== g.id), async () => fail((await supabase.rpc('leave_group', { gid: g.id })).error))
    },
    async markRead(channel: string) {
      if (!by) return
      const row = { person_id: by, channel, read_at: new Date().toISOString() }
      qc.setQueryData<ReadMark[]>(K.reads, l => (l ? [...l.filter(r => !(r.person_id === by && r.channel === channel)), row] : l))
      await supabase.from('chat_reads').upsert(row)
    },
  }
}

/* ------------------------------------------------------------------ requests */
export function useRequests() {
  useLive(['requests'], K.requests)
  return useQuery({
    queryKey: K.requests,
    queryFn: async (): Promise<Request[]> => {
      const { data, error } = await supabase.from('requests').select('*').order('created_at', { ascending: false })
      if (error) throw error
      return data as Request[]
    },
  })
}
export function useReplies(id: string | null) {
  useLive(['request_replies'], K.replies(id ?? '-'), !!id)
  return useQuery({
    queryKey: K.replies(id ?? '-'),
    enabled: !!id,
    queryFn: async (): Promise<Reply[]> => {
      const { data, error } = await supabase.from('request_replies').select('*').eq('request_id', id!).order('created_at')
      if (error) throw error
      return data as Reply[]
    },
  })
}

/** does this login answer requests to that department? (mirrors handles_dept in the database) */
export function useHandles() {
  const me = useMe()
  return (d: Dept) => me.can.full || me.profile?.role_id === d
}

export function useRequestDesk() {
  const qc = useQueryClient()
  const me = useMe()
  const by = me.person?.id ?? ''
  const myName = me.person?.name ?? 'Someone'
  const deptName = (d: Dept) => DEPTS.find(x => x.id === d)?.name ?? d
  /* who hears about a new request: whoever runs the floor, and the logins whose role is that department */
  const handlers = async (d: Dept) => {
    const { data } = await supabase.from('profiles').select('person_id, role_id').eq('role_id', d)
    const byRole = (data ?? []).map(x => x.person_id as string).filter(Boolean)
    const floor = me.people.filter(p => isSupervisor(me.people, p.id) || canFilePay(me.people, p.id)).map(p => p.id)
    return [...new Set([...byRole, ...(d === 'management' || d === 'operations' || !byRole.length ? floor : [])])].filter(x => x !== by)
  }
  return {
    async raise(r: Pick<Request, 'dept' | 'subject' | 'body' | 'priority'>) {
      const now = new Date().toISOString()
      const row = { ...r, id: crypto.randomUUID(), created_by: by, status: 'open' as const, assignee: null }
      await optimistic<Request[]>(qc, K.requests, l => [{ ...row, created_at: now, updated_at: now }, ...l],
        async () => fail((await supabase.from('requests').insert(row)).error))
      await notifyMany(await handlers(r.dept), 'request', `${deptName(r.dept)} request: ${r.subject}`,
        `${myName}${r.priority === 'high' ? ' - urgent' : ''}`, `/comms/requests?open=${row.id}`)
      return row.id
    },
    async move(r: Request, status: ReqStatus) {
      const patch = { status, ...(status === 'working' && !r.assignee ? { assignee: by } : {}) }
      await optimistic<Request[]>(qc, K.requests, l => l.map(x => (x.id === r.id ? { ...x, ...patch, updated_at: new Date().toISOString() } : x)),
        async () => fail((await supabase.from('requests').update(patch).eq('id', r.id)).error))
      if (r.created_by !== by) await notify(r.created_by, 'request', `Your request is ${REQ_STATES[status].toLowerCase()}`, `${r.subject} - ${myName}`, `/comms/requests?open=${r.id}`)
    },
    async assign(r: Request, assignee: string | null) {
      await optimistic<Request[]>(qc, K.requests, l => l.map(x => (x.id === r.id ? { ...x, assignee } : x)),
        async () => fail((await supabase.from('requests').update({ assignee }).eq('id', r.id)).error))
      if (assignee && assignee !== by) await notify(assignee, 'request', `A request is yours: ${r.subject}`, `Given to you by ${myName}`, `/comms/requests?open=${r.id}`)
    },
    async withdraw(r: Request) {
      await optimistic<Request[]>(qc, K.requests, l => l.filter(x => x.id !== r.id),
        async () => fail((await supabase.from('requests').delete().eq('id', r.id)).error))
    },
    async reply(r: Request, body: string) {
      const row = { id: crypto.randomUUID(), request_id: r.id, author: by, body, created_at: new Date().toISOString() }
      await optimistic<Reply[]>(qc, K.replies(r.id), l => [...l, row], async () => fail((await supabase.from('request_replies').insert(row)).error))
      /* the other side hears about it: the person who raised it, or whoever has it */
      const to = r.created_by === by ? (r.assignee ? [r.assignee] : await handlers(r.dept)) : [r.created_by]
      await notifyMany(to.filter(x => x !== by), 'request', `Reply on: ${r.subject}`, `${myName}: ${body.slice(0, 80)}`, `/comms/requests?open=${r.id}`)
    },
  }
}
