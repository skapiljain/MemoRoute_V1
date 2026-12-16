import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { fetchSubjects, type SubjectSummary } from '../lib/api/subjects.api'
import { isCurrentRetentionAccount, subscribeToStudyUpdates } from '../lib/retention-updates'

/** Keep the URL, subject lists, and open tabs in sync after library changes. */
export function useSubjectSelection() {
  const { user, isAuthenticated } = useAuth()
  const accountId = user?.id
  const [params, setParams] = useSearchParams()
  const requested = params.get('subject') ?? ''
  const [subjects, setSubjects] = useState<SubjectSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const sequence = useRef(0)
  const selected = subjects.some(subject => subject.name === requested) ? requested : subjects[0]?.name ?? ''

  const refreshSubjects = useCallback(async () => {
    if (!isAuthenticated) return
    const requestId = ++sequence.current
    setLoading(true)
    try {
      const result = await fetchSubjects()
      if (requestId !== sequence.current || !isCurrentRetentionAccount(accountId)) return
      setSubjects(result)
      setError('')
      setRevision(value => value + 1)
    } catch (caught) {
      if (requestId === sequence.current) setError(caught instanceof Error ? caught.message : 'Could not load subjects.')
    } finally {
      if (requestId === sequence.current) setLoading(false)
    }
  }, [isAuthenticated, accountId])

  useEffect(() => {
    // Network loading begins after this effect, and stale responses are invalidated on cleanup.
    const requests = sequence
    let active = true
    queueMicrotask(() => { if (active) void refreshSubjects() })
    return () => { active = false; requests.current++ }
  }, [refreshSubjects])

  useEffect(() => subscribeToStudyUpdates(accountId, () => { void refreshSubjects() }), [accountId, refreshSubjects])

  const setSelected = useCallback((name: string) => {
    setParams(previous => {
      const next = new URLSearchParams(previous)
      if (name) next.set('subject', name)
      else next.delete('subject')
      return next
    }, { replace: true })
  }, [setParams])

  useEffect(() => {
    if (!loading && !error && requested !== selected) setSelected(selected)
  }, [loading, error, requested, selected, setSelected])

  const subjectDeleted = (name: string) => {
    sequence.current++
    const remaining = subjects.filter(subject => subject.name !== name)
    setSubjects(remaining)
    setSelected(remaining[0]?.name ?? '')
    setLoading(false)
  }

  return { subjects, setSubjects, selected, setSelected, loading, error, revision, refreshSubjects, subjectDeleted }
}
