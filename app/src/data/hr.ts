// Quasar · designed and built by Haze
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { DocKind, HrDoc, HrFile } from '../domain/hrdocs'

/* The HR file (employee number, Arabic name, ID, contract dates, a copy of the ID) and the
   documents issued from it, with the signed scan of each. You see your own; whoever runs the
   floor sees and writes everyone's. Files go in the private 'hr-files' bucket. */
export const HR_BUCKET = 'hr-files'
const MAX_FILE = 20 * 1024 * 1024
const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message) }

export const EMPTY_FILE = (person_id: string): HrFile => ({
  person_id, employee_no: null, name_ar: '', title_ar: '', department: '', id_number: '', nationality: '', address: '',
  contract_start: null, contract_end: null, probation_end: null, rest_day: '', id_doc_path: null,
})

export const hrFilesKey = ['hr-files'] as const
export function useHrFiles(enabled = true) {
  return useQuery({
    queryKey: hrFilesKey,
    enabled,
    queryFn: async (): Promise<Record<string, HrFile>> => {
      const { data, error } = await supabase.from('hr_files').select('*')
      if (error) throw error
      return Object.fromEntries((data as HrFile[]).map(f => [f.person_id, f]))
    },
  })
}

async function upload(prefix: string, file: File) {
  if (!file.type.startsWith('image/') && file.type !== 'application/pdf') throw new Error('Choose a PDF or a picture.')
  if (file.size > MAX_FILE) throw new Error('That file is larger than 20 MB.')
  const path = `${prefix}-${Date.now()}-${file.name.replace(/[^\w.-]+/g, '_').slice(-60)}`
  const up = await supabase.storage.from(HR_BUCKET).upload(path, file, { contentType: file.type, upsert: false })
  if (up.error) throw new Error(up.error.message)
  return path
}

export function useHrFileAdmin() {
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: hrFilesKey })
  async function save(row: Partial<HrFile> & { person_id: string }) {
    const clean = { ...row, ...('employee_no' in row ? { employee_no: row.employee_no?.trim() || null } : {}), updated_at: new Date().toISOString() }
    const { error } = await supabase.from('hr_files').upsert(clean)
    if (error) throw new Error(error.code === '23505' ? `Employee number ${clean.employee_no} is already someone else's.` : error.code === '23514' ? 'Probation can be three months at most from the contract start.' : error.message)
    await refresh()
  }
  return {
    save,
    /** a copy of their ID or passport; replaces the one on file */
    async uploadId(f: HrFile, file: File) {
      const path = await upload(`${f.person_id}/id`, file)
      try { await save({ person_id: f.person_id, id_doc_path: path }) } catch (e) { await supabase.storage.from(HR_BUCKET).remove([path]); throw e }
      if (f.id_doc_path) await supabase.storage.from(HR_BUCKET).remove([f.id_doc_path])
    },
  }
}

export const hrDocsKey = ['hr-docs'] as const
export function useHrDocs(enabled = true) {
  return useQuery({
    queryKey: hrDocsKey,
    enabled,
    queryFn: async (): Promise<HrDoc[]> => {
      const { data, error } = await supabase.from('hr_documents').select('*').order('created_at', { ascending: false })
      if (error) throw error
      return data as HrDoc[]
    },
  })
}

export function useHrDocAdmin() {
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: hrDocsKey })
  return {
    async file(row: { person_id: string; kind: DocKind; doc_no: string; title: string; fields: Record<string, string>; warning_id: string | null; issued_on: string; issued_by: string }) {
      fail((await supabase.from('hr_documents').insert(row)).error); await refresh()
    },
    async setDelivery(d: HrDoc, delivery: HrDoc['delivery']) {
      fail((await supabase.from('hr_documents').update({ delivery }).eq('id', d.id)).error); await refresh()
    },
    /** the signed copy, scanned; replaces the one on file */
    async uploadScan(d: HrDoc, file: File) {
      const path = await upload(`${d.person_id}/${d.doc_no || d.id}`, file)
      const { error } = await supabase.from('hr_documents').update({ scan_path: path }).eq('id', d.id)
      if (error) { await supabase.storage.from(HR_BUCKET).remove([path]); throw new Error(error.message) }
      if (d.scan_path) await supabase.storage.from(HR_BUCKET).remove([d.scan_path])
      await refresh()
    },
    async remove(d: HrDoc) {
      fail((await supabase.from('hr_documents').delete().eq('id', d.id)).error)
      if (d.scan_path) await supabase.storage.from(HR_BUCKET).remove([d.scan_path])
      await refresh()
    },
  }
}

/** opens a private file in a new tab, by a link that lasts a minute */
export async function openHrFile(path: string) {
  const tab = window.open('', '_blank')
  const { data, error } = await supabase.storage.from(HR_BUCKET).createSignedUrl(path, 60)
  if (error || !data) { tab?.close(); throw new Error(error?.message ?? 'Could not open the file.') }
  if (tab) tab.location.href = data.signedUrl; else window.location.href = data.signedUrl
}
