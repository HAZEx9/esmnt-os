// Quasar · designed and built by Haze
import type { QueryClient, QueryKey } from '@tanstack/react-query'

/* Optimistic writes: what you did shows at once, the database catches up behind it.
   change() turns the cached rows into what they will be after the write. If the write fails,
   the screen goes back to exactly what it was and the error is thrown on for the caller's
   toast. Either way the cache is refetched afterwards (without waiting), so the server has
   the last word - ids, timestamps, and anything a trigger changed. */
export async function optimistic<T>(
  qc: QueryClient,
  key: QueryKey,
  change: (old: T) => T,
  write: () => Promise<unknown>,
  alsoRefresh: QueryKey[] = [],
) {
  await qc.cancelQueries({ queryKey: key })          // a refetch landing now would undo the change
  const before = qc.getQueryData<T>(key)
  if (before !== undefined) qc.setQueryData<T>(key, change(before))
  try {
    await write()
  } catch (e) {
    qc.setQueryData(key, before)
    throw e
  } finally {
    for (const k of [key, ...alsoRefresh]) void qc.invalidateQueries({ queryKey: k })
  }
}

/** a stand-in id for a row that exists only on screen until the server answers */
export const tempId = () => `tmp-${Math.random().toString(36).slice(2, 10)}`
