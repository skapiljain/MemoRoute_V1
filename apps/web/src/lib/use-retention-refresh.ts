import { useEffect, useState } from 'react'

/** All model calculation stays on the server. Hidden tabs do not poll. */
export function useRetentionRefresh() {
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const refresh = () => { if (!document.hidden) setRevision(v => v + 1) }
    const timer = window.setInterval(refresh, 5 * 60_000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return revision
}
