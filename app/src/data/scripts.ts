// Quasar · designed and built by Haze
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useMe, type Me } from '../lib/auth'
import { useLive } from './realtime'
import { optimistic } from '../lib/optimistic'
import { STARTER_PLAYBOOK, starterNodes, subtree, type PlayEntry, type TreeNode } from '../domain/callTree'

/* Sales › Scripts & rebuttals and the Tree. Everyone on staff reads them; owners and
   managers (whoever runs the floor or supervises a team) write them. Until a manager adopts
   the starter, the app shows the starter itself, marked as a draft. */

export const treeKey = ['sales-tree'] as const
export const playKey = ['sales-playbook'] as const
const fail = (error: { message: string } | null) => { if (error) throw new Error(error.message) }

/** may change the scripts and the Tree */
export const canEditScripts = (me: Me) => me.can.owner || me.can.full || me.can.supervise
/** sees the Tree button: owners, and whoever's role opens the Sales pages */
export const seesTree = (me: Me) =>
  me.can.owner || canEditScripts(me) || (me.pages ? me.pages.has('/sales/scripts') || me.pages.has('/sales/pipeline') : /sales|agent|closer|opener/i.test(me.person?.title ?? ''))

/* the starter, built once per load so its ids stay put while you look at it */
let starter: { nodes: TreeNode[]; play: PlayEntry[] } | null = null
export function starterCopy() {
  starter ??= {
    nodes: starterNodes(),
    play: STARTER_PLAYBOOK.map(p => ({ ...p, id: crypto.randomUUID() })),
  }
  return starter
}

export function useTreeNodes() {
  useLive(['sales_tree_nodes'], treeKey)
  return useQuery({
    queryKey: treeKey,
    queryFn: async (): Promise<TreeNode[]> => {
      const { data, error } = await supabase.from('sales_tree_nodes').select('*').order('sort')
      if (error) throw error
      return data as TreeNode[]
    },
  })
}

export function usePlaybook() {
  useLive(['sales_playbook'], playKey)
  return useQuery({
    queryKey: playKey,
    queryFn: async (): Promise<PlayEntry[]> => {
      const { data, error } = await supabase.from('sales_playbook').select('*').order('sort')
      if (error) throw error
      return data as PlayEntry[]
    },
  })
}

/** what to show: the saved tree, or the starter while nothing is saved */
export function useScripts() {
  const t = useTreeNodes(), p = usePlaybook()
  const loading = t.isLoading || p.isLoading
  const savedTree = (t.data?.length ?? 0) > 0, savedPlay = (p.data?.length ?? 0) > 0
  return {
    loading,
    error: t.error ?? p.error,
    nodes: savedTree ? t.data! : starterCopy().nodes,
    play: savedPlay ? p.data! : starterCopy().play,
    /** true while the tree or the playbook is still the unsaved starter */
    draftTree: !loading && !savedTree,
    draftPlay: !loading && !savedPlay,
  }
}

export function useScriptsAdmin() {
  const qc = useQueryClient()
  const me = useMe()
  const by = () => ({ updated_by: me.person?.id ?? null, updated_at: new Date().toISOString() })
  return {
    /** save the starter tree so it can be edited (parents go in before their children) */
    async adoptTree() {
      const rows = starterCopy().nodes.map(n => ({ ...n, goto_id: null, ...by() }))
      fail((await supabase.from('sales_tree_nodes').insert(rows)).error)
      for (const n of starterCopy().nodes.filter(x => x.goto_id))
        fail((await supabase.from('sales_tree_nodes').update({ goto_id: n.goto_id }).eq('id', n.id)).error)
      starter = null
      await qc.invalidateQueries({ queryKey: treeKey })
    },
    async adoptPlaybook() {
      fail((await supabase.from('sales_playbook').insert(starterCopy().play.map(p => ({ ...p, ...by() })))).error)
      starter = null
      await qc.invalidateQueries({ queryKey: playKey })
    },
    async addNode(row: Omit<TreeNode, 'id'>): Promise<string> {
      const id = crypto.randomUUID()
      const full = { ...row, id, ...by() }
      await optimistic<TreeNode[]>(qc, treeKey, l => [...l, full],
        async () => fail((await supabase.from('sales_tree_nodes').insert(full)).error))
      return id
    },
    async updateNode(id: string, patch: Partial<Omit<TreeNode, 'id'>>) {
      await optimistic<TreeNode[]>(qc, treeKey, l => l.map(n => (n.id === id ? { ...n, ...patch } : n)),
        async () => fail((await supabase.from('sales_tree_nodes').update({ ...patch, ...by() }).eq('id', id)).error))
    },
    async removeNode(id: string) {
      const gone = new Set(subtree(qc.getQueryData<TreeNode[]>(treeKey) ?? [], id))
      await optimistic<TreeNode[]>(qc, treeKey, l => l.filter(n => !gone.has(n.id)).map(n => (n.goto_id && gone.has(n.goto_id) ? { ...n, goto_id: null } : n)),
        async () => fail((await supabase.from('sales_tree_nodes').delete().eq('id', id)).error))
    },
    async swapNodes(a: TreeNode, b: TreeNode) {
      const sa = a.sort === b.sort ? b.sort + 1 : b.sort
      await optimistic<TreeNode[]>(qc, treeKey, l => l.map(n => (n.id === a.id ? { ...n, sort: sa } : n.id === b.id ? { ...n, sort: a.sort } : n)),
        async () => {
          fail((await supabase.from('sales_tree_nodes').update({ sort: sa }).eq('id', a.id)).error)
          fail((await supabase.from('sales_tree_nodes').update({ sort: a.sort }).eq('id', b.id)).error)
        })
    },
    async addEntry(row: Omit<PlayEntry, 'id'>) {
      const full = { ...row, id: crypto.randomUUID(), ...by() }
      await optimistic<PlayEntry[]>(qc, playKey, l => [...l, full],
        async () => fail((await supabase.from('sales_playbook').insert(full)).error))
      return full.id
    },
    async updateEntry(id: string, patch: Partial<Omit<PlayEntry, 'id'>>) {
      await optimistic<PlayEntry[]>(qc, playKey, l => l.map(e => (e.id === id ? { ...e, ...patch } : e)),
        async () => fail((await supabase.from('sales_playbook').update({ ...patch, ...by() }).eq('id', id)).error))
    },
    async removeEntry(id: string) {
      await optimistic<PlayEntry[]>(qc, playKey, l => l.filter(e => e.id !== id),
        async () => fail((await supabase.from('sales_playbook').delete().eq('id', id)).error))
    },
  }
}
