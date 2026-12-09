import { retentionLabel, topicRetention } from '../../lib/retention'
import {
	createContext,
	useEffect,
	useState,
	type ReactNode,
} from 'react'
import { Link, useNavigate } from 'react-router-dom'
import DraggableWidgetGrid, {
	type WidgetItem,
} from '@/components/ui/draggable-widget-grid'
import { useNotes } from '@/context/NotesContext'
import {
  computeRetentionBars,
  computeScoreDelta,
  computeSessionsLast7Days,
  computeStudyStreak,
  computeSubjectShares,
  formatReviewIntervalLabel,
} from '@/lib/dashboard-stats'

type Kind =
	| 'sessions'
	| 'retention'
	| 'streak'
	| 'weak'
	| 'explanations'
	| 'lector'
	| 'modes'
	| 'subjects'

interface Widget extends WidgetItem {
	kind: Kind
}

const WIDGETS: Widget[] = [
	{ id: 'sessions', kind: 'sessions', size: 'wide', label: 'Study sessions today' },
	{ id: 'retention', kind: 'retention', size: 'sm', label: 'Retention health' },
	{ id: 'streak', kind: 'streak', size: 'sm', label: 'Study streak' },
	{ id: 'weak', kind: 'weak', size: 'sm', label: 'Weak concepts' },
	{ id: 'explanations', kind: 'explanations', size: 'wide', label: 'Recent explanations' },
	{ id: 'lector', kind: 'lector', size: 'sm', label: 'LECTOR score' },
	{ id: 'modes', kind: 'modes', size: 'wide', label: 'Adaptive Revision Schedule' },
	{ id: 'subjects', kind: 'subjects', size: 'wide', label: 'Topics by subject' },
]

const LiveContext = createContext(true)

const PALETTE = [
	'[--background:#1e1917] [--color-background:#1e1917] [--foreground:#f5efe8] [--color-foreground:#f5efe8] [--card:rgba(255,255,255,0.07)] [--color-card:rgba(255,255,255,0.07)] [--card-foreground:#f5efe8] [--color-card-foreground:#f5efe8] [--muted-foreground:#b3a69a] [--color-muted-foreground:#b3a69a] [--border:rgba(255,255,255,0.14)] [--color-border:rgba(255,255,255,0.14)] [--ring:#e8c89b] [--color-ring:#e8c89b]',
].join(' ')

type Tone = 'ok' | 'warn' | 'err' | 'idle'

const DOT: Record<Tone, string> = {
	ok: 'bg-emerald-500',
	warn: 'bg-amber-500',
	err: 'bg-rose-500',
	idle: 'bg-muted-foreground/60',
}

const TEXT: Record<Tone, string> = {
	ok: 'text-emerald-700',
	warn: 'text-amber-700',
	err: 'text-rose-700',
	idle: 'text-muted-foreground',
}

const ACCENT = 'bg-gold'

function Shell({
	title,
	meta,
	children,
}: {
	title: string
	meta?: ReactNode
	children: ReactNode
}) {
	return (
		<section className="@container flex h-full flex-col gap-4 p-4 sm:p-[22px]">
			<header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-[14px] leading-none">
				<h3 className="truncate text-[12px] tracking-[0.1em] text-muted-foreground uppercase">
					{title}
				</h3>
				{meta && <span className="shrink-0 text-muted-foreground">{meta}</span>}
			</header>
			<div className="flex min-h-0 flex-1 flex-col">{children}</div>
		</section>
	)
}

function Big({
	children,
	unit,
	unitWide = false,
}: {
	children: ReactNode
	unit?: string
	unitWide?: boolean
}) {
	return (
		<p className="text-[28px] leading-none font-normal tracking-tight text-foreground tabular-nums @[240px]:text-[30px]">
			{children}
			{unit && (
				<span
					className={`text-[13px] tracking-normal text-muted-foreground ${
						unitWide ? 'sr-only @[200px]:not-sr-only' : ''
					}`}>
					{'\u00a0'}
					{unit}
				</span>
			)}
		</p>
	)
}

const fmt = (v: number) => v.toLocaleString('en-US')

function Dot({ tone, pulse = false }: { tone: Tone; pulse?: boolean }) {
	return (
		<span aria-hidden="true" className="relative inline-flex size-2 shrink-0">
			{pulse && (
				<span
					className={`absolute inset-0 animate-ping rounded-full opacity-50 motion-reduce:hidden ${DOT[tone]}`}
				/>
			)}
			<span className={`relative size-2 rounded-full ${DOT[tone]}`} />
		</span>
	)
}

function Row({
	children,
	value,
	className = '',
}: {
	children: ReactNode
	value: ReactNode
	className?: string
}) {
	return (
		<div className={`flex items-center gap-2 text-[13px] ${className}`}>
			<dt className="flex min-w-0 items-center gap-2 truncate text-foreground">
				{children}
			</dt>
			<dd className="ml-auto text-muted-foreground tabular-nums">{value}</dd>
		</div>
	)
}

function Sessions() {
	const { explanations, totalSessionsToday } = useNotes()
	const counts = computeSessionsLast7Days(explanations)
	const peak = Math.max(...counts, 1)
	const dayLabels = counts.map((_, index) => {
		const date = new Date()
		date.setUTCDate(date.getUTCDate() - (6 - index))
		return date.toLocaleDateString('en-US', { weekday: 'short' })
	})

	return (
		<Shell title="Study sessions" meta="last 7 days">
			<Big>{fmt(totalSessionsToday)}</Big>
			<div className="mt-auto">
				<div
					role="img"
					aria-label={`${fmt(totalSessionsToday)} Feynman sessions completed today.`}
					className="flex h-10 items-end gap-[3px]">
					{counts.map((count, index) => (
						<span
							key={dayLabels[index]}
							title={`${dayLabels[index]}: ${count} sessions`}
							className={`flex-1 rounded-full ${index === counts.length - 1 ? ACCENT : 'bg-foreground/15'}`}
							style={{ height: `${Math.max(12, (count / peak) * 100)}%` }}
						/>
					))}
				</div>
			</div>
		</Shell>
	)
}

function Retention() {
	const { retentionAverage, notes } = useNotes()
	const bars = computeRetentionBars(notes)
	const degraded = retentionAverage != null && retentionAverage < 85
	return (
		<Shell title="Estimated retention" meta="portfolio">
			<Big unit="retained" unitWide>
				{retentionLabel(retentionAverage)}
			</Big>
			<p
				className={`mt-3 flex items-center gap-2 text-[13px] ${
					degraded ? TEXT.warn : 'text-foreground'
				}`}>
				<Dot tone={degraded ? 'warn' : 'ok'} pulse />
				<span className="truncate">
					{retentionAverage == null ? 'Complete a test to start' : degraded ? 'Some concepts fading' : 'Retention on track'}
				</span>
			</p>
			<div className="mt-auto">
				<div
					role="img"
					aria-label="Retention health across your notes"
					className="flex h-5 gap-[2px] @[240px]:h-6">
					{bars.map((value, i) => (
						<span
							key={i}
							className={`flex-1 rounded-[1.5px] ${
								value >= 85 ? 'bg-emerald-400/80' : value >= 70 ? 'bg-gold/70' : 'bg-amber-400/80'
							}`}
							style={{ opacity: 0.35 + (value / 100) * 0.65 }}
						/>
					))}
				</div>
			</div>
		</Shell>
	)
}

function Streak() {
	const { explanations } = useNotes()
	const streak = computeStudyStreak(explanations)
	const counts = computeSessionsLast7Days(explanations)
	const max = Math.max(...counts, 1)

	return (
		<Shell title="Study streak" meta="consecutive days">
			<Big unit="days">{streak}</Big>
			<div
				role="img"
				aria-label={`Study streak of ${streak} days.`}
				className="mt-auto flex h-10 items-end gap-[3px]">
				{counts.map((count, i) => (
					<span
						key={i}
						className={`flex-1 rounded-full ${
							i === counts.length - 1 ? ACCENT : 'bg-foreground/15'
						}`}
						style={{ height: `${Math.max(12, (count / max) * 100)}%` }}
					/>
				))}
			</div>
		</Shell>
	)
}

function WeakConcepts() {
	const { notes } = useNotes()
	const weakNotes = notes.filter(n => topicRetention(n) !== null)
		.sort((a, b) => (topicRetention(a) ?? 0) - (topicRetention(b) ?? 0))
		.slice(0, 3)

	return (
		<Shell title="Weak concepts" meta="needs review">
			<Big unit="topics">{weakNotes.length}</Big>
			<dl className="mt-auto space-y-2">
				{weakNotes.map((n, i) => (
					<Row key={n.id} value={retentionLabel(topicRetention(n))}>
						<Dot tone={i === 0 ? 'err' : 'warn'} />
						<span className="truncate">{n.title}</span>
					</Row>
				))}
			</dl>
		</Shell>
	)
}

function Explanations() {
	const { explanations, avgLectorScore } = useNotes()
	const recent = explanations.slice(0, 4)
	return (
		<Shell
			title="Recent explanations"
			meta={
				<span className="flex items-center gap-1.5">
					<Dot tone="ok" pulse />
					live
				</span>
			}>
			<Big unit="avg LECTOR">{avgLectorScore.toFixed(1)}</Big>
			<ol
				aria-label="Most recent explanations"
				className="mt-auto space-y-2 text-[13px]">
				{recent.map((r, i) => {
					const tone: Tone = r.score >= 9.0 ? 'ok' : r.score >= 8.0 ? 'warn' : 'err'
					return (
						<li
							key={r.id}
							className={`grid grid-cols-[6px_minmax(0,1fr)_48px] items-center gap-3 @[440px]:grid-cols-[6px_100px_minmax(0,1fr)_20%_48px] ${
								i === 0 ? 'text-foreground' : 'text-muted-foreground'
							}`}>
							<Dot tone={tone} />
							<span className="truncate">{r.id.substring(0, 8)}</span>
							<span aria-hidden="true" className="hidden truncate @[440px]:block">
								{r.topic}
							</span>
							<span
								aria-hidden="true"
								className="hidden h-[3px] rounded-full bg-foreground/10 @[440px]:block">
								<span
									className={`block h-full rounded-full ${i === 0 ? ACCENT : 'bg-foreground/25'}`}
									style={{ width: `${(r.score / 10) * 100}%` }}
								/>
							</span>
							<span className="text-right tabular-nums">{r.score.toFixed(1)}</span>
						</li>
					)
				})}
			</ol>
		</Shell>
	)
}

function LectorScore() {
	const { avgLectorScore, explanations } = useNotes()
	const latestExp = explanations[0]
	const delta = computeScoreDelta(explanations)
	const correctness = latestExp ? (latestExp.correctness / 100).toFixed(2) : '—'
	const clarity = latestExp ? (latestExp.clarity / 100).toFixed(2) : '—'
	const completeness = latestExp ? (latestExp.completeness / 100).toFixed(2) : '—'

	return (
		<Shell title="LECTOR score">
			<div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
				<Big>{avgLectorScore.toFixed(2)}</Big>
				{latestExp && (
					<span className={`text-[14px] tabular-nums ${delta >= 0 ? TEXT.ok : TEXT.err}`}>
						<span aria-hidden="true">{delta >= 0 ? '↑' : '↓'} </span>
						{Math.abs(delta).toFixed(2)}
					</span>
				)}
			</div>
			<dl className="mt-auto space-y-2">
				<Row key="Correctness" value={correctness}>
					Correctness
				</Row>
				<Row key="Clarity" value={clarity}>
					Clarity
				</Row>
				<Row key="Completeness" value={completeness}>
					Completeness
				</Row>
			</dl>
		</Shell>
	)
}

function DueRevisions() {
	const { notes, studyMode, today: todayStr } = useNotes()
	const navigate = useNavigate()

	const dueNotes = notes.filter((n) => n.nextReviewDate)
	const dueTodayCount = notes.filter(
		(n) => n.nextReviewDate && n.nextReviewDate <= todayStr,
	).length

	return (
		<Shell
			title="Adaptive Revision Schedule"
			meta={
				<Link
					to="/calendar"
					className="text-xs text-[#e8c89b] hover:underline font-semibold flex items-center gap-1">
					Full Calendar →
				</Link>
			}>
			<Big unit="due for review today">{dueTodayCount}</Big>
			<ul className="mt-3 space-y-2 text-[13px]">
				{dueNotes.slice(0, 3).map((n) => {
					const isDueNow = Boolean(n.nextReviewDate && n.nextReviewDate <= todayStr)
					return (
						<li
							key={n.id}
							className="flex items-center justify-between gap-2 rounded-xl bg-foreground/5 p-2 border border-foreground/10 hover:border-gold/40 transition">
							<div className="flex items-center gap-2 truncate">
								<span className="text-base">{n.icon}</span>
								<span className="truncate font-semibold text-foreground">{n.title}</span>
							</div>

							<div className="flex items-center gap-2 shrink-0">
								<span
									className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
										isDueNow
											? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
											: 'bg-foreground/10 text-muted-foreground'
									}`}>
									{isDueNow
										? 'Due Today'
										: n.interval
											? formatReviewIntervalLabel(n.interval, studyMode)
											: n.nextReviewDate}
								</span>

								<button
									onClick={() =>
										navigate(`/concept/new?noteId=${n.id}&topic=${encodeURIComponent(n.title)}`)
									}
									className="rounded-lg bg-[#e8c89b]/20 hover:bg-[#e8c89b]/30 px-2.5 py-1 text-[10px] font-bold text-[#e8c89b] border border-[#e8c89b]/40 transition">
									Practice Test
								</button>
							</div>
						</li>
					)
				})}
			</ul>
		</Shell>
	)
}

const SWATCHES = [ACCENT, 'bg-gold/55', 'bg-gold/35', 'bg-foreground/20']

function Subjects() {
	const { notes } = useNotes()
	const subjects = computeSubjectShares(notes)

	return (
		<Shell title="Topics by subject" meta="all notes">
			<Big unit="concepts">{notes.length}</Big>
			{subjects.length === 0 ? (
				<p className="mt-auto text-[13px] text-muted-foreground">Add notes to see subject breakdown.</p>
			) : (
				<>
					<dl className="mt-auto grid grid-cols-2 gap-x-6 gap-y-2">
						{subjects.slice(0, 4).map((subject, index) => (
							<Row key={subject.name} value={`${Math.round(subject.share * 100)}%`}>
								<span
									aria-hidden="true"
									className={`size-1.5 shrink-0 rounded-full ${SWATCHES[index] ?? SWATCHES[3]}`}
								/>
								<span className="truncate">{subject.name}</span>
							</Row>
						))}
					</dl>
					<div
						role="img"
						aria-label={`Share of concepts by subject.`}
						className="mt-4 flex h-[3px] gap-[3px]">
						{subjects.slice(0, 4).map((subject, index) => (
							<span
								key={subject.name}
								className={`h-full rounded-full ${SWATCHES[index] ?? SWATCHES[3]}`}
								style={{ width: `${subject.share * 100}%` }}
							/>
						))}
					</div>
				</>
			)}
		</Shell>
	)
}

const VIEWS: Record<Kind, () => ReactNode> = {
	sessions: Sessions,
	retention: Retention,
	streak: Streak,
	weak: WeakConcepts,
	explanations: Explanations,
	lector: LectorScore,
	modes: DueRevisions,
	subjects: Subjects,
}

const renderWidget = (item: Widget) => {
	const View = VIEWS[item.kind]
	return <View />
}

const STORAGE_KEY = 'memoroute_dashboard_layout'

export function LearningDashboardGrid() {
	const [live, setLive] = useState(true)
	const [widgets, setWidgets] = useState<Widget[]>(() => {
		try {
			const saved = localStorage.getItem(STORAGE_KEY)
			if (saved) {
				const ids = JSON.parse(saved) as string[]
				const ordered = ids
					.map((id) => WIDGETS.find((w) => w.id === id))
					.filter(Boolean) as Widget[]
				if (ordered.length === WIDGETS.length) return ordered
			}
		} catch {
			/* use default */
		}
		return WIDGETS
	})

	useEffect(() => {
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches)
			setLive(false)
	}, [])

	const handleChange = (items: WidgetItem[]) => {
		const next = items.map((item) => {
			const found = WIDGETS.find((w) => w.id === item.id)
			return found ?? { ...item, kind: 'sessions' as Kind }
		}) as Widget[]
		setWidgets(next)
		localStorage.setItem(STORAGE_KEY, JSON.stringify(next.map((w) => w.id)))
	}

	return (
		<div
			className={`w-full text-foreground antialiased ${PALETTE}`}
			style={{ fontFamily: 'var(--font-sans)' }}>
			<p className="mb-4 text-[14px] text-muted-foreground">
				<span className="[@media(pointer:coarse)]:hidden">
					Drag and rearrange widgets to customize your learning dashboard.
				</span>
				<span className="hidden [@media(pointer:coarse)]:inline">
					Press and hold a widget, then drag to rearrange the layout.
				</span>
			</p>
			<section aria-labelledby="learning-dashboard-title">
				<h2 id="learning-dashboard-title" className="sr-only">
					Learning dashboard
				</h2>
				<LiveContext.Provider value={live}>
					<DraggableWidgetGrid
						items={widgets}
						onChange={handleChange}
						renderItem={(item) => renderWidget(item as Widget)}
					/>
				</LiveContext.Provider>
			</section>
		</div>
	)
}
