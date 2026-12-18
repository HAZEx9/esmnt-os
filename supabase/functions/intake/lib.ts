// ESMNT OS · built on Quasar by Haze
export const MB = 1024 * 1024
/* intake's checks, kept apart from the server so they can be tested on their own. */
export interface FileRule { max: number; kinds: Kind[]; bucket: string; name: string }
export type Kind = 'pdf' | 'doc' | 'docx' | 'jpeg' | 'png' | 'webm' | 'ogg' | 'mp4'
const eq = (b: Uint8Array, at: number, bytes: number[]) => bytes.every((x, i) => b[at + i] === x)
const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n))
export const KINDS: Record<Kind, { type: string; ext: string; test: (b: Uint8Array, name: string) => boolean }> = {
  pdf: { type: 'application/pdf', ext: 'pdf', test: b => ascii(b, 0, 5) === '%PDF-' },
  doc: { type: 'application/msword', ext: 'doc', test: b => eq(b, 0, [0xd0, 0xcf, 0x11, 0xe0]) },
  docx: { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ext: 'docx', test: (b, n) => eq(b, 0, [0x50, 0x4b, 0x03, 0x04]) && /\.docx$/i.test(n) },
  jpeg: { type: 'image/jpeg', ext: 'jpg', test: b => eq(b, 0, [0xff, 0xd8, 0xff]) },
  png: { type: 'image/png', ext: 'png', test: b => eq(b, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
  webm: { type: 'audio/webm', ext: 'webm', test: b => eq(b, 0, [0x1a, 0x45, 0xdf, 0xa3]) },
  ogg: { type: 'audio/ogg', ext: 'ogg', test: b => ascii(b, 0, 4) === 'OggS' },
  mp4: { type: 'audio/mp4', ext: 'm4a', test: b => ascii(b, 4, 4) === 'ftyp' },
}

export class Refusal extends Error { constructor(public status: number, msg: string) { super(msg) } }

export const clip = (s: unknown, n: number) => String(s ?? '').replaceAll('\0', '').trim().slice(0, n)
export const EMAIL = /^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s]{2,}$/
export const isoDate = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : null)
export const join = (...xs: unknown[]) => xs.map(x => clip(x, 80)).filter(Boolean).join(' ')
export interface Upload { buf: Uint8Array; size: number; name: string }
export function sniff(file: Upload, rule: FileRule) {
  if (file.size > rule.max) throw new Refusal(413, `A file is larger than ${Math.round(rule.max / MB)} MB.`)
  if (!file.size) return null
  const kind = rule.kinds.map(k => KINDS[k]).find(k => k.test(file.buf, file.name))
  if (!kind) throw new Refusal(415, 'One of the files is not a kind we accept.')
  return kind
}
