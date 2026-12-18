// Quasar · designed and built by Haze
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { since } from '../domain/dates'

export type CourseKind = 'core' | 'product' | 'compliance' | 'skills'
export interface Course { id: string; name: string; detail: string; body: string; minutes: number; kind: CourseKind; mandatory: boolean; quiz: string | null; created_by: string | null; created_at: string }
export interface Assignment { id: string; person_id: string; course_id: string; due: string | null; status: 'assigned' | 'started' | 'done'; assigned_by: string | null; created_at: string; done_at: string | null }
export interface Progress { person_id: string; course_id: string; cleared: Record<string, boolean>; accuracy: Record<string, number>; boss: boolean; boss_accuracy: number | null }

export const learningKey = ['learning'] as const
export function useLearning() {
  return useQuery({
    queryKey: learningKey,
    queryFn: async () => {
      const [c, a, p] = await Promise.all([
        supabase.from('courses').select('*').order('created_at'),
        supabase.from('course_assignments').select('*'),
        supabase.from('course_progress').select('*'),
      ])
      for (const r of [c, a, p]) if (r.error) throw r.error
      return { courses: c.data as Course[], assigned: a.data as Assignment[], progress: p.data as Progress[] }
    },
  })
}

/** minutes actually clocked in the Training status, across the record - never self-reported */
export function useTrainingMinutes(pid: string) {
  return useQuery({
    queryKey: ['training-mins', pid],
    enabled: !!pid,
    queryFn: async () => {
      const { data, error } = await supabase.from('away').select('used_min,running_since').eq('person_id', pid).eq('kind', 'training')
      if (error) throw error
      return (data ?? []).reduce((a, r) => a + r.used_min + (r.running_since ? since(r.running_since.slice(0, 5)) : 0), 0)
    },
  })
}

export function useLearningAdmin() {
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: learningKey })
  const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message) }
  return {
    async addCourse(row: Omit<Course, 'id' | 'created_at' | 'quiz'>) { fail((await supabase.from('courses').insert(row)).error); await refresh() },
    async removeCourse(id: string) { fail((await supabase.from('courses').delete().eq('id', id)).error); await refresh() },
    async assign(rows: { person_id: string; course_id: string; due: string | null; assigned_by: string }[]) {
      if (rows.length) fail((await supabase.from('course_assignments').insert(rows)).error)
      await refresh()
    },
    async unassign(id: string) { fail((await supabase.from('course_assignments').delete().eq('id', id)).error); await refresh() },
    async setStatus(id: string, status: Assignment['status']) {
      fail((await supabase.from('course_assignments').update({ status, done_at: status === 'done' ? new Date().toISOString() : null }).eq('id', id)).error)
      await refresh()
    },
    async saveProgress(p: Progress) { fail((await supabase.from('course_progress').upsert(p)).error); await refresh() },
  }
}
