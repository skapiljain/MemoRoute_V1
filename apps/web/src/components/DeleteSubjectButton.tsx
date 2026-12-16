import { useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useNotes } from '../context/NotesContext'
import { ApiError } from '../lib/api/client'
import { deleteSubject, type SubjectSummary } from '../lib/api/subjects.api'
import { isCurrentRetentionAccount, notifyStudyDataChanged } from '../lib/retention-updates'

export function DeleteSubjectButton({ subject, disabled, onDeleted }: {
  subject?: SubjectSummary
  disabled?: boolean
  onDeleted: (name: string) => void
}) {
  const { user } = useAuth()
  const { refreshFromApi } = useNotes()
  const dialog = useRef<HTMLDialogElement>(null)
  const submitting = useRef(false)
  const [target, setTarget] = useState<SubjectSummary | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const remove = async () => {
    if (!target || submitting.current) return
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      try { await deleteSubject(target.name) }
      catch (caught) {
        // A different tab may have already removed this subject.
        if (!(caught instanceof ApiError) || caught.code !== 'SUBJECT_NOT_FOUND') throw caught
      }
      dialog.current?.close()
      if (isCurrentRetentionAccount(user?.id)) {
        onDeleted(target.name)
        notifyStudyDataChanged(user?.id)
        void refreshFromApi()
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete this subject. Please retry.')
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  if (!subject) return null
  return <>
    <button type="button" disabled={disabled || busy} onClick={() => {
      setTarget(subject)
      setError('')
      dialog.current?.showModal()
    }} className="inline-flex items-center gap-2 rounded-lg border border-rose-300/25 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-300/10 disabled:opacity-45">
      <Trash2 className="h-3.5 w-3.5" /> Delete subject
    </button>
    <dialog ref={dialog} aria-label="Delete subject" onCancel={event => { if (submitting.current) event.preventDefault() }} className="m-auto w-[min(92vw,440px)] rounded-xl border border-white/15 bg-[#191b1c] p-6 text-white backdrop:bg-black/70">
      <h2 className="text-xl font-semibold">Delete {target?.name}?</h2>
      <p className="mt-4 text-sm leading-6 text-white/75">This permanently deletes this subject, its {target?.topicCount ?? 0} {target?.topicCount === 1 ? 'topic' : 'topics'} and {target?.resourceCount ?? 0} {target?.resourceCount === 1 ? 'resource' : 'resources'}, including uploaded files, practice results, and subject calendar entries. This cannot be undone.</p>
      <p className="mt-3 text-xs leading-5 text-white/60">Past retention charts will keep their recorded history.</p>
      {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
      <div className="mt-6 flex justify-end gap-3">
        <button type="button" autoFocus disabled={busy} onClick={() => dialog.current?.close()} className="rounded-lg px-4 py-2 text-sm disabled:opacity-50">Cancel</button>
        <button type="button" disabled={busy} onClick={() => void remove()} className="rounded-lg bg-rose-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Deleting…' : 'Delete permanently'}</button>
      </div>
    </dialog>
  </>
}
