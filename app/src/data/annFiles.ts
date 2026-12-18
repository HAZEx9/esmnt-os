// Quasar · designed and built by Haze
import { useQuery } from '@tanstack/react-query'
import { BACKEND, supabase } from '../lib/supabase'

/* Files on announcements: kept in Cloud Storage, behind links the API signs. The API checks
   every upload again (gcp/api/announce-files.mjs); these checks only save a wasted upload. */

export interface Attachment { path: string; name: string; type: string; size: number }
export type AttKind = 'image' | 'video' | 'file'

const MB = 1024 * 1024
export const ATT_LIMITS: Record<AttKind, { max: number; types: Record<string, string[]> }> = {
  image: { max: 15 * MB, types: {
    'image/jpeg': ['jpg', 'jpeg'], 'image/png': ['png'], 'image/gif': ['gif'], 'image/webp': ['webp'],
    'image/heic': ['heic'], 'image/heif': ['heif'],
  } },
  video: { max: 200 * MB, types: { 'video/mp4': ['mp4', 'm4v'], 'video/webm': ['webm'], 'video/quicktime': ['mov'] } },
  file: { max: 25 * MB, types: {
    'application/pdf': ['pdf'], 'application/msword': ['doc'],
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['docx'],
    'application/vnd.ms-excel': ['xls'], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['xlsx'],
    'application/vnd.ms-powerpoint': ['ppt'], 'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['pptx'],
    'text/plain': ['txt'], 'text/csv': ['csv'], 'application/zip': ['zip'], 'application/x-zip-compressed': ['zip'],
  } },
}
export const MAX_ATTACHMENTS = 10
/* what the file picker offers */
export const ATT_ACCEPT = Object.values(ATT_LIMITS).flatMap(k => Object.entries(k.types).flatMap(([t, exts]) => [t, ...exts.map(e => `.${e}`)])).join(',')

/* browsers leave some types blank or vague; the extension settles it */
const BY_EXT: Record<string, string> = {}
for (const k of Object.values(ATT_LIMITS)) for (const [t, exts] of Object.entries(k.types)) for (const e of exts) BY_EXT[e] ??= t

export const extOf = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '')
export function kindOf(type: string): AttKind | null {
  for (const [kind, k] of Object.entries(ATT_LIMITS) as [AttKind, typeof ATT_LIMITS.image][]) if (k.types[type]) return kind
  return null
}
export function typeFor(file: File) {
  const t = file.type.toLowerCase()
  const kind = kindOf(t)
  return kind && ATT_LIMITS[kind].types[t].includes(extOf(file.name)) ? t : BY_EXT[extOf(file.name)] ?? t
}
/** null when the file may go up, or why it may not */
export function checkFile(file: File): string | null {
  const type = typeFor(file)
  const kind = kindOf(type)
  if (!kind) return `${file.name}: that kind of file cannot go on an announcement. Use a picture, a video, a PDF, an Office file, text or a zip.`
  if (!file.size) return `${file.name} is empty.`
  const max = ATT_LIMITS[kind].max
  if (file.size > max) return `${file.name} is ${sizeText(file.size)}. ${kind === 'image' ? 'Pictures' : kind === 'video' ? 'Videos' : 'Files'} can be up to ${max / MB} MB.`
  return null
}
export function sizeText(n: number) {
  return n >= MB ? `${(n / MB).toFixed(n >= 10 * MB ? 0 : 1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`
}

/** sends one file up; the API decides where it lives */
export async function uploadAttachment(file: File): Promise<Attachment> {
  const type = typeFor(file)
  /* on Supabase the first folder is the poster, which is how the bucket's rules know whose it is */
  const owner = BACKEND === 'supabase' ? `${(await supabase.rpc('my_person')).data ?? 'unknown'}/` : ''
  const { data, error } = await supabase.storage.from('announcements').upload(`${owner}${crypto.randomUUID()}/${file.name}`, file, { contentType: type })
  if (error || !data) throw new Error(error?.message ?? 'The upload failed.')
  return { path: data.path, name: file.name, type, size: file.size }
}
export async function removeAttachments(paths: string[]) {
  if (!paths.length) return
  const { error } = await supabase.storage.from('announcements').remove(paths)
  if (error) throw new Error(error.message)
}

/** links to show or download the files, renewed before they run out */
export function useAttachmentUrls(paths: string[]) {
  const key = [...paths].sort()
  return useQuery({
    queryKey: ['ann-files', ...key],
    enabled: key.length > 0,
    staleTime: 50 * 60_000,
    refetchInterval: 50 * 60_000,
    queryFn: async (): Promise<Record<string, string>> => {
      const b = supabase.storage.from('announcements') as unknown as {
        createSignedUrls?: (p: string[], s: number) => Promise<{ data: { path: string | null; signedUrl: string }[] | null; error: Error | null }>
        createSignedUrl: (p: string, s: number) => Promise<{ data: { signedUrl: string } | null; error: Error | null }>
      }
      const out: Record<string, string> = {}
      if (b.createSignedUrls) {
        const { data, error } = await b.createSignedUrls(key, 3600)
        if (error) throw error
        for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl
      } else {
        await Promise.all(key.map(async p => { const { data } = await b.createSignedUrl(p, 3600); if (data) out[p] = data.signedUrl }))
      }
      return out
    },
  })
}
