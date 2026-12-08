import type { ImportantDateItem, NoteItem } from '../context/NotesContext'

export function sortDueTopics(a: NoteItem, b: NoteItem, dates: ImportantDateItem[], today: string): number {
  const deadline = (subject: string) => dates.filter(d => d.subject === subject && d.priority !== 'low' && d.date >= today).map(d => d.date).sort()[0] ?? '9999'
  return (a.nextReviewDate ?? '').localeCompare(b.nextReviewDate ?? '')
    || (a.practiceCount ? a.retentionHealth : 101) - (b.practiceCount ? b.retentionHealth : 101)
    || deadline(a.subject).localeCompare(deadline(b.subject))
    || a.title.localeCompare(b.title) || a.id.localeCompare(b.id)
}
