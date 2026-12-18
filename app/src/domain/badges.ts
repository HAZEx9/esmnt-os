// Quasar · designed and built by Haze
/* Mission-control badges: an emoji (or an image URL) picked in HR. Everyone has one by
   default, picked stably from their id so it never changes on its own. */
export const BADGES = ['🚀', '🔥', '🎯', '🦄', '🏆', '⚡', '🦈', '🎸', '🐯', '👑', '🧠', '💥']

export function badgeFor(id: string, badge: string | null | undefined) {
  if (badge) return badge
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973
  return BADGES[h % BADGES.length]
}
export function isImageBadge(b: string) {
  return /^https?:\/\//.test(b) || /^data:image\//.test(b)
}
