import { useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { createSubject, type SubjectSummary } from '../lib/api/subjects.api'
export function AddSubjectButton({ onCreated }: { onCreated?: (subject: SubjectSummary) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      const subject = await createSubject(name.trim())
      dialog.current?.close(); setName('')
      if (onCreated) onCreated(subject)
      else navigate(`/subjects?subject=${encodeURIComponent(subject.name)}`)
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not create subject.') }
    finally { setBusy(false) }
  }
  return <>
    <button type="button" onClick={() => { setError(''); dialog.current?.showModal() }} className="my-3 rounded-lg bg-[#e8c89b] px-4 py-2 text-sm font-semibold text-[#211b18]">Add subject</button>
    <dialog ref={dialog} aria-label="Add subject" className="m-auto w-[min(92vw,420px)] rounded-xl border border-white/15 bg-[#191b1c] p-6 text-white backdrop:bg-black/70">
      <form onSubmit={event => void submit(event)}>
        <h2 className="text-xl font-semibold">Add subject</h2>
        <label className="mt-5 block text-sm">Subject name<input autoFocus required maxLength={120} value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Physics" className="mt-2 w-full rounded-lg border border-white/20 bg-black/20 p-3" /></label>
        <p className="mt-3 text-xs text-white/60">You can add topics and resources later.</p>
        {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
        <div className="mt-5 flex justify-end gap-3"><button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button><button disabled={busy || !name.trim()} className="rounded-lg bg-[#e8c89b] px-4 py-2 text-[#211b18] disabled:opacity-50">{busy ? 'Creating…' : 'Create subject'}</button></div>
      </form>
    </dialog>
  </>
}
