import { useEffect, useState } from 'react'
import type { RetentionHistory, RetentionPoint } from '../../lib/api/analytics.api'
import { retentionLabel } from '../../lib/retention'
import { activeChartDomain, chartLinePath } from '../../lib/retention-chart'

const BLUE = '#2478b5'
const ORANGE = '#e67532'
const date = (at: string) => new Date(at).toLocaleString('en', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' })
const shortDate = (at: number, hours: boolean) => new Date(at).toLocaleString('en', hours
  ? { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hour12: false }
  : { timeZone: 'UTC', month: 'short', day: 'numeric' })
type Series = 'recorded' | 'estimated'
type Marker = { id: string; point: RetentionPoint; series: Series }

export function RetentionChart({ data }: { data: RetentionHistory }) {
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 639px)').matches)
  const [focusedId, setFocusedId] = useState<string | null>(null)
  useEffect(() => {
    const media = window.matchMedia('(max-width: 639px)')
    const update = () => setCompact(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  // Recorded snapshots are plotted at their real timestamps, never carried forward to now.
  const records = data.points
  const estimates = data.estimatedPoints ?? []
  const domain = activeChartDomain(data.start, data.end, [...records, ...estimates])
  const valid = (p: RetentionPoint) => p.score !== null && Number.isFinite(p.score)
    && Number.isFinite(Date.parse(p.at)) && Date.parse(p.at) >= domain.start && Date.parse(p.at) <= domain.end
  const recorded = records.filter(valid)
  const projected = estimates.filter(valid)
  const hasScores = recorded.length > 0 || projected.length > 0

  const width = compact ? 480 : 800
  const right = width - 30
  const left = 58
  const top = 28
  const bottom = 246
  const x = (at: string) => left + (Date.parse(at) - domain.start) / (domain.end - domain.start) * (right - left)
  const y = (score: number) => bottom - score / 100 * (bottom - top)
  const positions = (points: RetentionPoint[]) => points.map(p => valid(p) ? { x: x(p.at), y: y(p.score!) } : null)
  const recordedPath = chartLinePath(positions(records), true)
  // These are already dense analytic samples. Keep real test jumps and gaps exact.
  const estimatedPath = chartLinePath(positions(estimates))
  const latest = estimates.at(-1)
  const currentEstimate = latest && valid(latest) ? { ...latest, reason: 'Current estimated retention' } : null
  const lastRecord = recorded.at(-1)
  const markers: Marker[] = [
    ...recorded.map((point, i) => ({ id: `recorded-${point.at}-${i}`, point, series: 'recorded' as const })),
    ...projected.filter(p => p.kind !== 'decay').map((point, i) => ({ id: `estimated-${point.at}-${i}`, point, series: 'estimated' as const })),
    ...(currentEstimate ? [{ id: 'estimated-current', point: currentEstimate, series: 'estimated' as const }] : []),
  ]
  const active = markers.find(m => m.id === focusedId) ?? markers.find(m => m.id === 'estimated-current') ?? markers.at(-1)
  const describe = (marker: Marker) => `${date(marker.point.at)} UTC · ${retentionLabel(marker.point.score)} ${marker.series} · ${marker.point.rated} tested topics · ${marker.point.reason}`
  const tickCount = compact ? 3 : 5
  const ticks = Array.from({ length: tickCount }, (_, i) => domain.start + (domain.end - domain.start) * i / (tickCount - 1))
  const hours = domain.end - domain.start <= 2 * 86400000
  const sparseEstimates = projected.length > 0 && Date.parse(projected.at(-1)!.at) - Date.parse(projected[0]!.at) < (domain.end - domain.start) / 10
  const tableRows = [
    ...(data.opening ? [{ ...data.opening, reason: `Prior reading · ${data.opening.reason}`, series: 'Recorded' }] : []),
    ...records.map(p => ({ ...p, series: 'Recorded' })),
    ...markers.filter(m => m.series === 'estimated').map(m => ({ ...m.point, series: 'Estimated' })),
  ].sort((a, b) => a.at.localeCompare(b.at))

  return <>
    {hasScores ? <>
    <div className="mt-5 overflow-hidden rounded-xl border border-[#dfe6ed] bg-[#fbfcfe] text-[#283b4b]">
      <div className="flex flex-wrap items-center justify-between gap-4 px-4 pb-2 pt-5 sm:px-6">
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium sm:text-sm" aria-label="Chart legend">
          <span className="inline-flex items-center gap-2"><span className="relative h-0.5 w-7 bg-[#2478b5]" aria-hidden="true"><span className="absolute left-2 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full border-2 border-[#2478b5] bg-[#fbfcfe]" /></span>Recorded retention</span>
          <span className="inline-flex items-center gap-2"><span className="relative h-0.5 w-7 bg-[#e67532]" aria-hidden="true"><span className="absolute left-2 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full border-2 border-[#e67532] bg-[#fbfcfe]" /></span>Estimated retention</span>
        </div>
        <div className="flex items-center gap-4 text-xs tabular-nums">
          {lastRecord && <span className="text-[#365369]">Last recorded <strong className="ml-1 text-[#17669d]">{retentionLabel(lastRecord.score)}</strong></span>}
          <span className="rounded-md bg-[#fff0e5] px-2.5 py-1.5 text-[#9c4519]">Estimated now <strong className="ml-1">{retentionLabel(data.retentionEstimate ? data.retentionEstimate.score : currentEstimate?.score ?? null)}</strong></span>
        </div>
      </div>
      <svg viewBox={`0 0 ${width} 310`} className="block w-full" role="group" aria-label="Estimated retention over time. Blue line recorded retention; orange line estimated retention. Vertical axis percent; horizontal axis UTC time.">
        <desc>Blue connectors guide the eye between recorded snapshots. Orange follows the memory estimate only where modeled data exists. Test changes and missing data remain distinct.</desc>
        {[0,25,50,75,100].map(value => <g key={value}>
          <line x1={left} x2={right} y1={y(value)} y2={y(value)} stroke="#e2e8ee" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <text x={left - 12} y={y(value) + 4} textAnchor="end" fill="#5d7182" fontSize={compact ? 17 : 11}>{value}%</text>
        </g>)}
        <path d={`M ${left} ${top} V ${bottom} H ${right}`} fill="none" stroke="#71818e" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        {ticks.map((tick, i) => <g key={tick}>
          <line x1={x(new Date(tick).toISOString())} x2={x(new Date(tick).toISOString())} y1={bottom} y2={bottom + 5} stroke="#71818e" />
          <text x={x(new Date(tick).toISOString())} y={bottom + 24} textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'} fill="#5d7182" fontSize={compact ? 17 : 11}>{shortDate(tick, hours)}</text>
        </g>)}
        <text x={(left + right) / 2} y="299" textAnchor="middle" fill="#5d7182" fontSize={compact ? 15 : 10}>Time (UTC)</text>
        <path data-testid="recorded-retention-path" d={recordedPath} fill="none" stroke={BLUE} strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <path data-testid="estimated-retention-path" d={estimatedPath} fill="none" stroke={ORANGE} strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {markers.map(marker => {
          const color = marker.series === 'recorded' ? BLUE : ORANGE
          const highlighted = active?.id === marker.id
          return <g key={marker.id} role="button" tabIndex={0} aria-label={describe(marker)} className="group cursor-pointer outline-none" onFocus={() => setFocusedId(marker.id)} onMouseEnter={() => setFocusedId(marker.id)} onClick={() => setFocusedId(marker.id)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setFocusedId(marker.id) } }}>
            <title>{describe(marker)}</title>
            <circle cx={x(marker.point.at)} cy={y(marker.point.score!)} r={compact ? 18 : 12} fill="transparent" />
            {highlighted && <circle cx={x(marker.point.at)} cy={y(marker.point.score!)} r={compact ? 12 : 8} fill={color} opacity="0.15" />}
            <circle data-focus-ring="true" className="opacity-0 group-focus-visible:opacity-100" cx={x(marker.point.at)} cy={y(marker.point.score!)} r={compact ? 14 : 10} fill="none" stroke="#283b4b" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            <circle cx={x(marker.point.at)} cy={y(marker.point.score!)} r={compact ? 6 : 4.5} fill="#fbfcfe" stroke={color} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
          </g>
        })}
      </svg>
      <div className="border-t border-[#e5ebf0] px-4 py-3 sm:px-6">
        <p aria-live="polite" className="text-xs leading-5 text-[#425b6e] sm:text-sm">{active ? describe(active) : 'Focus or hover over a point to see its details.'}</p>
      </div>
    </div>
    <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs leading-5 text-white/60">
      <p>Blue connects recorded readings. Orange is a modeled estimate.</p>
      <p>{new Date(domain.start).toLocaleDateString('en', { timeZone: 'UTC', dateStyle: 'medium' })} – {new Date(domain.end).toLocaleDateString('en', { timeZone: 'UTC', dateStyle: 'medium' })}</p>
    </div>
    {sparseEstimates && <p className="mt-1 text-xs leading-5 text-white/60">Estimated tracking began {date(projected[0]!.at)} UTC. Its orange line grows as more time is tracked.</p>}
    </> : <p className="py-12 text-center text-white/60">No retention scores in this period. Complete a test to start your graph.</p>}
    <details className="mt-4"><summary className="w-fit cursor-pointer rounded text-sm text-[#e8c89b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e8c89b]">View graph data</summary><div className="overflow-x-auto"><table className="mt-3 min-w-[680px] w-full text-left text-sm [&_th]:pr-4 [&_td]:pr-4"><thead><tr><th>Time (UTC)</th><th>Retention</th><th>Type</th><th>Tested topics</th><th>Event</th></tr></thead><tbody>{tableRows.map((p,i) => <tr key={`${p.series}-${p.at}-${i}`} className="border-t border-white/10"><td className="whitespace-nowrap py-2">{date(p.at)}</td><td>{retentionLabel(p.score)}</td><td>{p.series}</td><td>{p.rated}</td><td>{p.reason}</td></tr>)}</tbody></table></div></details>
  </>
}
