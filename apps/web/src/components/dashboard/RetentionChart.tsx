import { useEffect, useState } from 'react'
import type { RetentionHistory, RetentionPoint } from '../../lib/api/analytics.api'
import { retentionLabel } from '../../lib/retention'
import { activeChartDomain, chartLinePath, historicalLineSamples } from '../../lib/retention-chart'

const THEME_KEY = 'memoroute_chart_theme'
const palettes = {
  dark: { background: 'var(--theme-panel)', border: 'var(--glass-border)', text: '#edf0f3', muted: '#a8b1ba', grid: '#343b42', axis: '#798895', blue: '#69b7ff', orange: '#ff9654', green: '#4ade80', badge: '#36291f', badgeText: '#ffb785', forecast: '#ff96540a', focus: '#f3f4f5' },
  light: { background: '#fbfcfe', border: '#dfe6ed', text: '#283b4b', muted: '#5d7182', grid: '#e2e8ee', axis: '#71818e', blue: '#2478b5', orange: '#e67532', green: '#15803d', badge: '#fff0e5', badgeText: '#9c4519', forecast: '#e6753208', focus: '#283b4b' },
}
type Theme = keyof typeof palettes
type Series = 'history' | 'revision' | 'estimated'
type Marker = { id: string; point: RetentionPoint; series: Series }
const date = (at: string) => new Date(at).toLocaleString('en', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' })
const shortDate = (at: number, hours: boolean) => new Date(at).toLocaleString('en', hours
  ? { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hour12: false }
  : { timeZone: 'UTC', month: 'short', day: 'numeric' })
const validPoint = (p: RetentionPoint) => p.score !== null && Number.isFinite(p.score) && Number.isFinite(Date.parse(p.at))

export function RetentionChart({ data }: { data: RetentionHistory }) {
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 639px)').matches)
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const [theme, setTheme] = useState<Theme>(() => {
    try { return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark' } catch { return 'dark' }
  })
  const colors = palettes[theme]
  const chooseTheme = (next: Theme) => {
    setTheme(next)
    try { localStorage.setItem(THEME_KEY, next) } catch { /* The control still works when storage is unavailable. */ }
  }
  useEffect(() => {
    const media = window.matchMedia('(max-width: 639px)')
    const update = () => setCompact(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  const now = Date.parse(data.end)
  const estimates = data.estimatedPoints ?? []
  // Revision checkpoints use the selected aggregate at completion, exactly where the estimate resets.
  const revisions = data.revisionPoints ?? estimates.filter(p => p.kind === 'review')
  // Keep earlier saved readings visible, but prefer the matching model checkpoint at a revision.
  const revisionTimes = new Set(revisions.filter(validPoint).map(p => Date.parse(p.at)))
  const history = data.points.filter(p => validPoint(p) && Date.parse(p.at) <= now && !revisionTimes.has(Date.parse(p.at)))
  const forecast = (data.forecastPoints ?? []).filter(p => Date.parse(p.at) >= now)
  const end = Math.max(now, ...forecast.filter(validPoint).map(p => Date.parse(p.at)))
  const domain = activeChartDomain(data.start, new Date(end).toISOString(), [...history, ...revisions, ...estimates, ...forecast])
  const valid = (p: RetentionPoint) => validPoint(p) && Date.parse(p.at) >= domain.start && Date.parse(p.at) <= domain.end
  const recorded = revisions.filter(p => valid(p) && Date.parse(p.at) <= now)
  const earlier = history.filter(valid)
  const projected = estimates.filter(p => valid(p) && Date.parse(p.at) <= now)
  const future = forecast.filter(valid)
  const hasScores = earlier.length > 0 || recorded.length > 0 || projected.length > 0 || future.length > 0
  const width = compact ? 480 : 800
  const left = 58, right = width - 30, top = 28, bottom = 246
  const x = (at: string) => left + (Date.parse(at) - domain.start) / (domain.end - domain.start) * (right - left)
  const y = (score: number) => bottom - score / 100 * (bottom - top)
  const positions = (points: RetentionPoint[]) => points.map(p => valid(p) ? { x: x(p.at), y: y(p.score!) } : null)
  const estimatedPath = chartLinePath(positions(estimates))
  // Connect earlier saved readings to the first model sample without changing either dataset.
  const historicalPath = chartLinePath(positions(historicalLineSamples(data.points, projected.length ? projected : future)), true)
  const forecastPath = chartLinePath(positions(forecast))
  const latest = estimates.at(-1) ?? forecast[0]
  const currentEstimate = latest && valid(latest) ? { ...latest, reason: 'Current estimated retention' } : null
  const lastRevision = recorded.at(-1)
  const lastHistory = earlier.at(-1)
  const lastForecast = future.at(-1)
  const hasForecast = !!lastForecast && Date.parse(lastForecast.at) > now
  const markers: Marker[] = [
    ...projected.filter(p => p.kind !== 'decay' && p.kind !== 'review').map((point, i) => ({ id: `estimated-${point.at}-${i}`, point, series: 'estimated' as const })),
    ...(currentEstimate ? [{ id: 'estimated-current', point: currentEstimate, series: 'estimated' as const }] : []),
    ...earlier.map((point, i) => ({ id: `history-${point.at}-${i}`, point, series: 'history' as const })),
    // Draw the smaller blue dots above orange so both colors remain visible at a revision.
    ...recorded.map((point, i) => ({ id: `revision-${point.at}-${i}`, point, series: 'revision' as const })),
  ]
  const active = markers.find(m => m.id === focusedId) ?? markers.find(m => m.id === 'estimated-current') ?? markers.at(-1)
  const describe = (marker: Marker) => `${date(marker.point.at)} UTC · ${retentionLabel(marker.point.score)} ${marker.series === 'revision' ? 'retention at revision (average)' : marker.series === 'history' ? 'recorded last-test average' : marker.series} · ${marker.point.rated} tested topics · ${marker.point.reason}`
  const tickCount = compact ? 3 : 5
  const ticks = Array.from({ length: tickCount }, (_, i) => domain.start + (domain.end - domain.start) * i / (tickCount - 1))
  const hours = domain.end - domain.start <= 2 * 86400000
  const tableRows = [
    ...(data.opening ? [{ ...data.opening, reason: `Prior reading · ${data.opening.reason}`, series: 'Last-test average' }] : []),
    ...data.points.map(p => ({ ...p, series: 'Last-test average' })),
    ...recorded.map(p => ({ ...p, series: 'Revision checkpoint' })),
    ...markers.filter(m => m.series === 'estimated').map(m => ({ ...m.point, series: 'Estimated' })),
    ...(hasForecast ? [{ ...lastForecast, series: 'Forecast' }] : []),
  ].sort((a, b) => a.at.localeCompare(b.at))

  return <>
    {hasScores ? <>
      <div data-testid="retention-chart" data-chart-theme={theme} className="mt-5 overflow-hidden rounded-xl border" style={{ background: colors.background, borderColor: colors.border, color: colors.text }}>
        <div className="flex flex-wrap items-center justify-between gap-4 px-4 pb-3 pt-5 sm:px-6">
          <div className="flex flex-wrap gap-x-5 gap-y-3 text-xs font-medium sm:text-sm" aria-label="Chart legend">
            <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: colors.blue }} aria-hidden="true" />Retention at revision</span>
            {earlier.length > 0 && <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full border-2" style={{ borderColor: colors.blue }} aria-hidden="true" />Recorded history</span>}
            <span className="inline-flex items-center gap-2"><span className="relative h-0.5 w-8" style={{ background: colors.orange }} aria-hidden="true"><span className="absolute left-3 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border-2" style={{ borderColor: colors.orange, background: colors.background }} /></span>Estimated retention</span>
          </div>
          <div role="group" aria-label="Chart theme" className="flex rounded-lg border p-0.5" style={{ borderColor: colors.border }}>
            {(['dark', 'light'] as const).map(option => <button key={option} type="button" aria-pressed={theme === option} onClick={() => chooseTheme(option)} className="rounded-md px-3 py-1.5 text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" style={{ color: theme === option ? colors.badgeText : colors.muted, background: theme === option ? colors.badge : 'transparent' }}>{option === 'dark' ? 'Dark' : 'Light'}</button>)}
          </div>
          <div className="flex w-full flex-wrap items-center justify-between gap-3 text-xs tabular-nums" style={{ color: colors.muted }}>
            {lastRevision ? <span>Last revision <strong className="ml-1" style={{ color: colors.blue }}>{retentionLabel(lastRevision.score)}</strong></span> : lastHistory ? <span>Last recorded <strong className="ml-1" style={{ color: colors.blue }}>{retentionLabel(lastHistory.score)}</strong></span> : <span>No recorded readings in this period</span>}
            <span className="rounded-md px-2.5 py-1.5" style={{ background: colors.badge, color: colors.badgeText }}>Estimated now <strong className="ml-1">{retentionLabel(data.retentionEstimate ? data.retentionEstimate.score : currentEstimate?.score ?? null)}</strong></span>
          </div>
        </div>
        <svg viewBox={`0 0 ${width} 310`} className="block w-full" role="group" aria-label="Estimated retention over time. Filled blue points show retention at revision; outlined blue points show recorded history; orange line shows estimated retention. Vertical axis percent; horizontal axis UTC time.">
          <desc>A solid orange curve connects earlier recorded readings to the modeled history. Earlier readings keep their original dates and values. Filled revision checkpoints meet the orange estimate at completion. Green marks now. The dotted orange line in the shaded future area forecasts no additional revisions. The time scale is continuous across history and forecast.</desc>
          {hasForecast && <>
            <rect x={x(data.end)} y={top} width={right - x(data.end)} height={bottom - top} fill={colors.forecast} />
            <line data-testid="retention-now-line" x1={x(data.end)} x2={x(data.end)} y1={top} y2={bottom} stroke={colors.green} strokeDasharray="3 4" />
            <text data-testid="retention-now-label" x={Math.max(left, x(data.end) - 5)} y={top - 10} textAnchor={x(data.end) - left < 50 ? 'start' : 'end'} fill={colors.green} fontSize={compact ? 14 : 10}>Now · {shortDate(now, false)}</text>
            {right - x(data.end) > (compact ? 100 : 65) && <text x={(x(data.end) + right) / 2} y={top - 10} textAnchor="middle" fill={colors.muted} fontSize={compact ? 14 : 10}>Forecast</text>}
          </>}
          {[0,25,50,75,100].map(value => <g key={value}>
            <line x1={left} x2={right} y1={y(value)} y2={y(value)} stroke={colors.grid} strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <text x={left - 12} y={y(value) + 4} textAnchor="end" fill={colors.muted} fontSize={compact ? 17 : 11}>{value}%</text>
          </g>)}
          <path d={`M ${left} ${top} V ${bottom} H ${right}`} fill="none" stroke={colors.axis} strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {ticks.map((tick, i) => <g key={tick}>
            <line x1={x(new Date(tick).toISOString())} x2={x(new Date(tick).toISOString())} y1={bottom} y2={bottom + 5} stroke={colors.axis} />
            <text x={x(new Date(tick).toISOString())} y={bottom + 24} textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'} fill={colors.muted} fontSize={compact ? 17 : 11}>{shortDate(tick, hours)}</text>
          </g>)}
          <text x={(left + right) / 2} y="299" textAnchor="middle" fill={colors.muted} fontSize={compact ? 15 : 10}>Time (UTC)</text>
          <path data-testid="historical-retention-path" d={historicalPath} fill="none" stroke={colors.orange} strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <path data-testid="estimated-retention-path" d={estimatedPath} fill="none" stroke={colors.orange} strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <path data-testid="forecast-retention-path" d={forecastPath} fill="none" stroke={colors.orange} strokeWidth="2.75" strokeDasharray="1 7" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {markers.map(marker => {
            const revision = marker.series === 'revision'
            const color = marker.id === 'estimated-current' ? colors.green : revision || marker.series === 'history' ? colors.blue : colors.orange
            return <g key={marker.id} data-series={marker.series} data-at={marker.point.at} data-score={marker.point.score} role="button" tabIndex={0} aria-label={describe(marker)} className="group cursor-pointer outline-none" onFocus={() => setFocusedId(marker.id)} onMouseEnter={() => setFocusedId(marker.id)} onClick={() => setFocusedId(marker.id)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setFocusedId(marker.id) } }}>
              <title>{describe(marker)}</title>
              <circle cx={x(marker.point.at)} cy={y(marker.point.score!)} r={compact ? 18 : 12} fill="transparent" />
              {active?.id === marker.id && <circle cx={x(marker.point.at)} cy={y(marker.point.score!)} r={compact ? 12 : 8} fill={color} opacity="0.15" />}
              <circle data-focus-ring="true" className="opacity-0 group-focus-visible:opacity-100" cx={x(marker.point.at)} cy={y(marker.point.score!)} r={compact ? 14 : 10} fill="none" stroke={colors.focus} strokeWidth="2" vectorEffect="non-scaling-stroke" />
              <circle data-point="true" cx={x(marker.point.at)} cy={y(marker.point.score!)} r={revision ? compact ? 4.5 : 3.5 : compact ? 6.5 : 5} fill={revision ? color : colors.background} stroke={color} strokeWidth={revision ? 1 : 2.5} vectorEffect="non-scaling-stroke" />
            </g>
          })}
        </svg>
        <div className="border-t px-4 py-3 sm:px-6" style={{ borderColor: colors.border }}><p aria-live="polite" className="text-xs leading-5 sm:text-sm" style={{ color: colors.muted }}>{active ? describe(active) : 'Focus or hover over a point to see its details.'}</p></div>
      </div>
      <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs leading-5 text-white/60">
        <p>Filled blue dots mark completed revisions; outlined blue dots show earlier recorded readings. Orange shows estimated retention. Values average the tested topics in this view.</p>
        <p>{new Date(domain.start).toLocaleDateString('en', { timeZone: 'UTC', dateStyle: 'medium' })} – {new Date(domain.end).toLocaleDateString('en', { timeZone: 'UTC', dateStyle: 'medium' })}</p>
      </div>
      {hasForecast && <p className="mt-1 text-xs leading-5 text-white/60">Green marks now. The dotted orange line forecasts the next 7 days if you do not complete another revision.</p>}
      {earlier.length > 0 && <p className="mt-1 text-xs leading-5 text-white/60">Recorded readings keep their saved values. Orange connects earlier readings, then follows the retention estimate.</p>}
    </> : <p className="py-12 text-center text-white/60">No retention scores in this period. Complete a test to start your graph.</p>}
    <details className="mt-4"><summary className="w-fit cursor-pointer rounded text-sm text-[#e8c89b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e8c89b]">View graph data</summary><div className="overflow-x-auto"><table className="mt-3 min-w-[680px] w-full text-left text-sm [&_th]:pr-4 [&_td]:pr-4"><thead><tr><th>Time (UTC)</th><th>Retention</th><th>Type</th><th>Tested topics</th><th>Event</th></tr></thead><tbody>{tableRows.map((p,i) => <tr key={`${p.series}-${p.at}-${i}`} className="border-t border-white/10"><td className="whitespace-nowrap py-2">{date(p.at)}</td><td>{retentionLabel(p.score)}</td><td>{p.series}</td><td>{p.rated}</td><td>{p.reason}</td></tr>)}</tbody></table></div></details>
  </>
}
