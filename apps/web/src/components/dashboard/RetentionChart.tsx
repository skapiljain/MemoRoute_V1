import { useState } from 'react'
import type { RetentionHistory, RetentionPoint } from '../../lib/api/analytics.api'
const date = (at: string) => new Date(at).toLocaleString('en', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' })
export function RetentionChart({ data }: { data: RetentionHistory }) {
  const [focused, setFocused] = useState<RetentionPoint | null>(null)
  const records = [...(data.opening ? [{ ...data.opening, at: data.start!, reason: `Opening value (recorded ${date(data.opening.at)})` }] : []), ...data.points]
  const rated = records.filter(p => p.score !== null)
  if (!rated.length) return <p className="py-12 text-center text-white/60">No retention scores in this period. Complete a test to start your graph.</p>
  const start = new Date(data.start ?? records[0]!.at).getTime()
  const end = Math.max(start + 1, new Date(data.end).getTime())
  const x = (at: string) => 60 + (new Date(at).getTime() - start) / (end - start) * 700
  const y = (score: number) => 250 - score * 2
  let path = ''; let last: RetentionPoint | null = null
  for (const point of records) {
    if (point.score === null) { last = null; continue }
    path += last ? ` H ${x(point.at)} V ${y(point.score)}` : ` M ${x(point.at)} ${y(point.score)}`
    last = point
  }
  if (last) path += ' H 760'
  return <>
    <svg viewBox="0 0 800 310" className="mt-4 w-full" role="group" aria-label="Recorded retention over time. Vertical axis retention percent; horizontal axis UTC time.">
      {[0,25,50,75,100].map(value => <g key={value}><line x1="60" x2="760" y1={y(value)} y2={y(value)} stroke="#ffffff20"/><text x="48" y={y(value)+4} textAnchor="end" fill="#aaa" fontSize="12">{value}%</text></g>)}
      <text x="12" y="145" transform="rotate(-90 12 145)" fill="#bbb" fontSize="12">Retention</text>
      <path d={path} fill="none" stroke="#e8c89b" strokeWidth="3" />
      {rated.map((point, i) => <circle key={`${point.at}-${i}`} cx={x(point.at)} cy={y(point.score!)} r="5" fill="#e8c89b" stroke="#151719" strokeWidth="2" tabIndex={0} role="button" aria-label={`${date(point.at)} UTC: ${point.score}%, ${point.reason}`} onFocus={() => setFocused(point)} onMouseEnter={() => setFocused(point)} onClick={() => setFocused(point)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setFocused(point) } }}><title>{date(point.at)} UTC · {point.score}% · {point.reason}</title></circle>)}
      <text x="60" y="275" fill="#aaa" fontSize="12">{date(new Date(start).toISOString())}</text><text x="760" y="275" textAnchor="end" fill="#aaa" fontSize="12">{date(data.end)}</text><text x="410" y="302" textAnchor="middle" fill="#bbb" fontSize="12">Time (UTC)</text>
    </svg>
    <p aria-live="polite" className="min-h-10 text-sm text-white/60">{focused ? `${date(focused.at)} UTC · ${focused.score}% · ${focused.rated} topics tested · ${focused.reason}` : 'Focus or hover over a point to view its recorded score.'}</p>
    {rated.length === 1 && <p className="text-sm text-white/60">Complete another test to see your trend.</p>}
    <details className="mt-4"><summary className="cursor-pointer text-sm text-[#e8c89b]">View graph data</summary><div className="overflow-x-auto"><table className="mt-3 w-full text-left text-sm"><thead><tr><th>Time (UTC)</th><th>Retention</th><th>Tested topics</th><th>Event</th></tr></thead><tbody>{records.map((p,i) => <tr key={i} className="border-t border-white/10"><td className="py-2">{date(p.at)}</td><td>{p.score === null ? 'Not rated' : `${p.score}%`}</td><td>{p.rated}</td><td>{p.reason}</td></tr>)}</tbody></table></div></details>
  </>
}
