import { useEffect, useState } from 'react'
import type { RetentionHistory, RetentionPoint } from '../../lib/api/analytics.api'
import { retentionLabel } from '../../lib/retention'

const axisDate = (at: string) => new Date(at).toLocaleDateString('en', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' })
const date = (at: string) => new Date(at).toLocaleString('en', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' })
export function RetentionChart({ data }: { data: RetentionHistory }) {
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 639px)').matches)
  useEffect(() => {
    const media = window.matchMedia('(max-width: 639px)')
    const update = () => setCompact(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  const width = compact ? 480 : 800
  const right = width - 40
  const [focused, setFocused] = useState<RetentionPoint | null>(null)
  const records = [...(data.opening ? [{ ...data.opening, at: data.start!, reason: `Opening value (recorded ${date(data.opening.at)})` }] : []), ...data.points]
  const estimates = data.estimatedPoints ?? []
  const projected = estimates.filter(p => p.score !== null)
  const recorded = records.filter(p => p.score !== null)
  if (!projected.length && !recorded.length) return <p className="py-12 text-center text-white/60">No retention scores in this period. Complete a test to start your graph.</p>
  const start = new Date(data.start ?? records[0]?.at ?? estimates[0]!.at).getTime()
  const end = Math.max(start + 1, new Date(data.end).getTime())
  const x = (at: string) => 60 + (new Date(at).getTime() - start) / (end - start) * (right - 60)
  const y = (score: number) => 250 - score * 2
  let curve = ''; let connected = false
  for (const point of estimates) {
    if (point.score === null) { connected = false; continue }
    curve += ` ${connected ? 'L' : 'M'} ${x(point.at)} ${y(point.score)}`
    connected = true
  }
  // Legacy aggregates cannot reconstruct topic-level memory; preserve their recorded steps.
  const legacy = records.filter(p => !data.estimatedFrom || p.at < data.estimatedFrom)
  let steps = ''; let previous: RetentionPoint | null = null
  for (const point of legacy) {
    if (point.score === null) { previous = null; continue }
    steps += previous ? ` H ${x(point.at)} V ${y(point.score)}` : ` M ${x(point.at)} ${y(point.score)}`
    previous = point
  }
  if (previous) steps += ` H ${data.estimatedFrom ? x(data.estimatedFrom) : right}`
  const markers = estimates.filter(p => p.score !== null && p.kind !== 'decay')
  const latest = projected.at(-1)
  const controls = [...legacy.filter(p => p.score !== null), ...markers, ...(latest ? [{ ...latest, reason: 'Current estimated retention' }] : [])]
  const describe = (p: RetentionPoint) => `${date(p.at)} UTC · ${retentionLabel(p.score)} ${p.kind ? 'estimated' : 'recorded'} · ${p.rated} tested topics · ${p.reason}`
  return <>
    <div className="mt-4 flex flex-wrap gap-4 text-xs text-white/70"><span>━━ Estimated retention</span>{legacy.length > 0 && <span>┄┄ Earlier recorded history</span>}</div>
    <svg viewBox={`0 0 ${width} 310`} className="mt-2 w-full" role="group" aria-label="Estimated retention over time. Vertical axis retention percent; horizontal axis UTC time.">
      <desc>Retention estimates decay between completed tests. Test events may raise or lower the estimate. Recorded test scores and review dates stay unchanged.</desc>
      {[0,25,50,75,100].map(value => <g key={value}><line x1="60" x2={right} y1={y(value)} y2={y(value)} stroke="#ffffff20"/><text x="48" y={y(value)+4} textAnchor="end" fill="#aaa" fontSize={compact ? 18 : 12}>{value}%</text></g>)}
      {!compact && <text x="12" y="145" transform="rotate(-90 12 145)" fill="#bbb" fontSize="12">Retention</text>}
      <path data-testid="recorded-retention-path" d={steps} fill="none" stroke="#aaa" strokeWidth="2" strokeDasharray="5 5" />
      <path data-testid="estimated-retention-path" d={curve} fill="none" stroke="#e8c89b" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      {controls.map((point, i) => <circle key={`${point.at}-${i}`} cx={x(point.at)} cy={y(point.score!)} r="5" fill={point.kind ? '#e8c89b' : '#aaa'} stroke="#151719" strokeWidth="2" tabIndex={0} role="button" aria-label={describe(point)} onFocus={() => setFocused(point)} onMouseEnter={() => setFocused(point)} onClick={() => setFocused(point)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setFocused(point) } }}><title>{describe(point)}</title></circle>)}
      <text x="60" y="275" fill="#aaa" fontSize={compact ? 18 : 12}>{axisDate(new Date(start).toISOString())}</text><text x={right} y="275" textAnchor="end" fill="#aaa" fontSize={compact ? 18 : 12}>{axisDate(data.end)}</text><text x={(60 + right) / 2} y="302" textAnchor="middle" fill="#bbb" fontSize={compact ? 18 : 12}>Time (UTC)</text>
    </svg>
    <p aria-live="polite" className="min-h-10 text-sm text-white/70">{focused ? describe(focused) : 'Focus or hover over a marker to view its details.'}</p>
    <p className="text-xs text-white/60">A model estimate based on your test results and review strength, not a measurement of exactly what you remember.</p>
    <details className="mt-4"><summary className="cursor-pointer text-sm text-[#e8c89b]">View graph data</summary><div className="overflow-x-auto"><table className="mt-3 min-w-[680px] w-full text-left text-sm [&_th]:pr-4 [&_td]:pr-4"><thead><tr><th>Time (UTC)</th><th>Retention</th><th>Type</th><th>Tested topics</th><th>Event</th></tr></thead><tbody>{[...records, ...controls.filter(p => p.kind)].sort((a, b) => a.at.localeCompare(b.at)).map((p,i) => <tr key={i} className="border-t border-white/10"><td className="whitespace-nowrap py-2">{date(p.at)}</td><td>{retentionLabel(p.score)}</td><td>{p.kind ? 'Estimated' : 'Recorded'}</td><td>{p.rated}</td><td>{p.reason}</td></tr>)}</tbody></table></div></details>
  </>
}
