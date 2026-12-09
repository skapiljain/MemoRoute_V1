export interface ChartCoordinate { x: number; y: number }

/** Visual connectors before modeled history begins; original samples and gaps stay intact. */
export function historicalLineSamples<T extends { at: string; score: number | null }>(recorded: T[], modeled: T[]): T[] {
  const firstEstimate = modeled.find(p => p.score !== null && Number.isFinite(p.score) && Number.isFinite(Date.parse(p.at)))
  if (!firstEstimate) return []
  const boundary = Date.parse(firstEstimate.at)
  const earlier = recorded.filter(p => Number.isFinite(Date.parse(p.at)) && Date.parse(p.at) < boundary)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  return earlier.some(p => p.score !== null && Number.isFinite(p.score)) ? [...earlier, firstEstimate] : []
}

const move = (point: ChartCoordinate) => `M ${point.x} ${point.y}`
const line = (point: ChartCoordinate) => `L ${point.x} ${point.y}`
const bound = (value: number, a: number, b: number) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), value))

/** Cubic Hermite tangents with the Fritsch–Carlson monotonicity limiter. */
function smoothRun(points: ChartCoordinate[]): string[] {
  if (points.length < 2) return []
  const intervals = points.slice(1).map((point, i) => point.x - points[i]!.x)
  const slopes = intervals.map((interval, i) => (points[i + 1]!.y - points[i]!.y) / interval)
  if ([...intervals, ...slopes].some(value => !Number.isFinite(value))) return points.slice(1).map(line)
  const tangents = [slopes[0]!]
  for (let i = 1; i < points.length - 1; i++) {
    const before = slopes[i - 1]!, after = slopes[i]!
    if (before === 0 || after === 0 || Math.sign(before) !== Math.sign(after)) {
      tangents.push(0)
    } else {
      const left = intervals[i - 1]!, right = intervals[i]!
      const w1 = 2 * right + left, w2 = right + 2 * left
      tangents.push((w1 + w2) / (w1 / before + w2 / after))
    }
  }
  tangents.push(slopes.at(-1)!)
  for (let i = 0; i < slopes.length; i++) {
    const slope = slopes[i]!
    if (slope === 0) {
      tangents[i] = 0; tangents[i + 1] = 0
      continue
    }
    const a = tangents[i]! / slope, b = tangents[i + 1]! / slope
    const magnitude = Math.hypot(a, b)
    if (magnitude > 3) {
      const factor = 3 / magnitude
      tangents[i] = factor * a * slope; tangents[i + 1] = factor * b * slope
    }
  }
  if (tangents.some(value => !Number.isFinite(value))) return points.slice(1).map(line)
  return points.slice(1).map((point, i) => {
    const previous = points[i]!, third = intervals[i]! / 3
    const y1 = bound(previous.y + tangents[i]! * third, previous.y, point.y)
    const y2 = bound(point.y - tangents[i + 1]! * third, previous.y, point.y)
    return `C ${previous.x + third} ${y1} ${point.x - third} ${y2} ${point.x} ${point.y}`
  })
}

/** Null/invalid samples split paths. Equal or reversed x values retain exact straight jumps. */
export function chartLinePath(points: Array<ChartCoordinate | null>, smooth = false): string {
  const commands: string[] = []
  let run: ChartCoordinate[] = []
  const flush = () => {
    commands.push(...(smooth ? smoothRun(run) : run.slice(1).map(line)))
    run = []
  }
  for (const point of points) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      flush()
      continue
    }
    if (!run.length) {
      commands.push(move(point)); run.push(point)
    } else if (point.x <= run.at(-1)!.x) {
      flush(); commands.push(line(point)); run.push(point)
    } else {
      run.push(point)
    }
  }
  flush()
  return commands.join(' ')
}

/** Crop unused history without synthesizing observations or extending beyond the response time. */
export function activeChartDomain(start: string | null, end: string, points: Array<{ at: string; score: number | null }>): { start: number; end: number } {
  const endTime = Date.parse(end)
  if (!Number.isFinite(endTime)) throw new RangeError('The chart end must be a valid timestamp.')
  const parsedStart = start == null ? Number.NaN : Date.parse(start)
  const requestedStart = Number.isFinite(parsedStart) && parsedStart < endTime ? parsedStart : null
  const times = points.filter(point => point.score !== null && Number.isFinite(point.score))
    .map(point => Date.parse(point.at)).filter(time => Number.isFinite(time) && time <= endTime)
  if (!times.length) return { start: requestedStart ?? endTime - 86400000, end: endTime }
  const earliest = Math.min(...times)
  const first = Math.max(earliest, requestedStart ?? earliest)
  // A genuine observation only at now needs a visible horizontal scale, not invented earlier data.
  return { start: first < endTime ? first : endTime - 86400000, end: endTime }
}
