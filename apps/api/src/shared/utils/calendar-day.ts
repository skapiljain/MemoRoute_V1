/** Date-only values are encoded at UTC midnight; they are not instants. */
export function calendarDay(now = new Date(), timeZone = 'UTC'): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  const part = (type: string) => parts.find(p => p.type === type)!.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

export function dayDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`)
}

export function addDays(day: string, days: number): string {
  const date = dayDate(day)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((dayDate(to).getTime() - dayDate(from).getTime()) / 86_400_000)
}

/** First instant of a local day, including days with a DST offset transition. */
export function calendarDayStart(day: string, timeZone: string): Date {
  const nominal = dayDate(day).getTime()
  let low = nominal - 36 * 3600000
  let high = nominal + 36 * 3600000
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    if (calendarDay(new Date(mid), timeZone) < day) low = mid + 1
    else high = mid
  }
  return new Date(low)
}
