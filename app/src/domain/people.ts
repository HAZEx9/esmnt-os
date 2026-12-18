// Quasar · designed and built by Haze
/* People and the permission rules, exactly as the original app decides them:
   - an owner holds every permission, whoever reports to them
   - a supervisor is an owner, or anyone somebody reports to
   - the payroll right is an explicit flag; unset, it follows supervision
   - full floor access (the books, Admin › Shift and Data, editing the directory)
     is supervision or the payroll right */
export interface Person {
  id: string
  /** the name everyone sees: their alias, or their real name when they have none (see withAlias) */
  name: string
  /** the real name, for HR only (the database's people.name) */
  real_name?: string
  /** the working name; shown everywhere in place of the real name */
  alias: string | null
  title: string | null
  manager_id: string | null
  shift_id: string | null
  badge: string | null
  email: string | null
  phone: string | null
  dob: string | null
  start_date: string | null
  note: string | null
  payroll: boolean | null
  owner: boolean
  /** 'left': kept on record, off the floor and the pickers. Older rows (and the demo) may lack it: active. */
  status?: 'active' | 'left'
  end_date?: string | null
  left_reason?: string
  /** system-made record number for their file (absent until the person-file migration runs) */
  record_no?: number | null
}

export const isActive = (p: Pick<Person, 'status'>) => p.status !== 'left'

export function byId(people: Person[], id: string | null | undefined) {
  return id ? people.find(p => p.id === id) : undefined
}
export function isOwner(people: Person[], id: string | null | undefined) {
  return !!byId(people, id)?.owner
}
export function isSupervisor(people: Person[], id: string | null | undefined) {
  if (!id) return false
  return isOwner(people, id) || people.some(p => p.manager_id === id)
}
export function canFilePay(people: Person[], id: string | null | undefined) {
  const p = byId(people, id)
  if (!p) return false
  if (p.payroll === true) return true
  if (p.payroll === false) return false
  return isSupervisor(people, id)
}
export function hasFullAccess(people: Person[], id: string | null | undefined) {
  return isSupervisor(people, id) || canFilePay(people, id)
}
export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()
}

/* Aliases come first: a row from the database keeps its real name in real_name, and name
   becomes the alias (or the real name when there is none), so every screen shows the alias. */
export function withAlias<T extends { name: string; alias: string | null; real_name?: string }>(p: T): T {
  const real = p.real_name ?? p.name
  return { ...p, real_name: real, name: p.alias?.trim() || real }
}
/** a patch as the app writes it → the columns the database stores (real_name is people.name) */
export function toDbPatch(patch: Partial<Person>): Record<string, unknown> {
  const { name: _shown, real_name, ...rest } = patch
  void _shown
  return real_name !== undefined ? { ...rest, name: real_name } : rest
}
