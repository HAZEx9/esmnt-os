// Quasar · designed and built by Haze
import { badgeFor, isImageBadge } from '../domain/badges'
import type { Person } from '../domain/people'

export function Badge({ p, id }: { p?: Person; id: string }) {
  const b = badgeFor(id, p?.badge)
  return isImageBadge(b) ? <img src={b} alt="" /> : <>{b}</>
}
