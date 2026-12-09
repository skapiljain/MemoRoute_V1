export const RETENTION_UPDATED_EVENT = 'memoroute:retention-updated'
export const RETENTION_UPDATE_KEY = 'memoroute_retention_update'

/** Check identity locally; the invalidation signal itself contains no account data. */
export function isCurrentRetentionAccount(accountId: string | undefined): boolean {
  if (!accountId) return false
  try {
    const saved = JSON.parse(localStorage.getItem('memoroute_auth') ?? 'null') as { id?: unknown } | null
    return saved?.id === accountId
  } catch {
    return false
  }
}

/** Called only after a completed revision has been persisted by the API. */
export function notifyRevisionCompleted(accountId: string | undefined): void {
  if (!isCurrentRetentionAccount(accountId)) return
  window.dispatchEvent(new Event(RETENTION_UPDATED_EVENT))
  try {
    // A different nonce delivers repeated completions to other same-origin tabs.
    localStorage.setItem(RETENTION_UPDATE_KEY, `${Date.now()}:${Math.random()}`)
  } catch {
    // Same-window listeners still work when optional cross-tab storage is unavailable.
  }
}

export function subscribeToRevisionUpdates(accountId: string | undefined, refresh: () => void, listenLocally = true): () => void {
  const localUpdate = () => { if (isCurrentRetentionAccount(accountId)) refresh() }
  const storageUpdate = (event: StorageEvent) => {
    if (event.key === RETENTION_UPDATE_KEY && event.newValue !== null && event.newValue !== event.oldValue
      && (!event.storageArea || event.storageArea === localStorage)) localUpdate()
  }
  if (listenLocally) window.addEventListener(RETENTION_UPDATED_EVENT, localUpdate)
  window.addEventListener('storage', storageUpdate)
  return () => {
    if (listenLocally) window.removeEventListener(RETENTION_UPDATED_EVENT, localUpdate)
    window.removeEventListener('storage', storageUpdate)
  }
}
