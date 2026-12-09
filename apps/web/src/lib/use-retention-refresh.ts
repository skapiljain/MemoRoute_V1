import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { isCurrentRetentionAccount, subscribeToRevisionUpdates } from './retention-updates'

/** All model calculation stays on the server. Hidden tabs do not poll. */
export function useRetentionRefresh({ listenForLocalRevisions = true }: { listenForLocalRevisions?: boolean } = {}) {
  const { user } = useAuth()
  const accountId = user?.id
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const refresh = () => { if (!document.hidden && isCurrentRetentionAccount(accountId)) setRevision(v => v + 1) }
    const timer = window.setInterval(refresh, 5 * 60_000)
    const unsubscribe = subscribeToRevisionUpdates(accountId, refresh, listenForLocalRevisions)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      unsubscribe()
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [accountId, listenForLocalRevisions])
  return revision
}
