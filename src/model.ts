/** 0 = Monday … 6 = Sunday (training week). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

export type Exercise = {
  id: string
  name: string
  color: string
  /** Days this exercise is scheduled. */
  days: Weekday[]
}

export type Entry = {
  id: string
  exerciseId: string
  date: string
  reps: number
  minutes: number
}

export const WEEKDAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"] as const
export const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const

export const EXERCISE_COLORS = [
  "#4493F8",
  "#57AB5A",
  "#E3B341",
  "#F47067",
  "#BC8CFF",
  "#39D0D0",
  "#F69D50",
  "#8B949E",
] as const

export function newId(): string {
  return crypto.randomUUID()
}

export function isoDate(date: Date): string {
  const year = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${year}-${m}-${d}`
}

export function formatToolbarDate(date: Date): string {
  return date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })
}

export function formatShortToolbarDate(date: Date): string {
  return date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })
}

export function formatGroupDay(iso: string, todayIso: string): string {
  const date = new Date(`${iso}T12:00:00`)
  const base = date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })
  return iso === todayIso ? `${base} · Today` : base
}

/** JS getDay(): 0 Sun … 6 Sat → our Weekday 0 Mon … 6 Sun */
export function toWeekday(date: Date): Weekday {
  const js = date.getDay()
  return ((js + 6) % 7) as Weekday
}

export function weekdayFromIso(iso: string): Weekday {
  return toWeekday(new Date(`${iso}T12:00:00`))
}

export function addDays(iso: string, delta: number): string {
  const date = new Date(`${iso}T12:00:00`)
  date.setDate(date.getDate() + delta)
  return isoDate(date)
}

/** Monday of the week containing `iso` (ISO-ish Mon-start week). */
export function weekStartMonday(iso: string): string {
  const weekday = weekdayFromIso(iso)
  return addDays(iso, -weekday)
}

export function weekDates(aroundIso: string): string[] {
  const start = weekStartMonday(aroundIso)
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

export function nextExerciseColor(exercises: Exercise[]): string {
  const used = new Set(exercises.map((exercise) => exercise.color))
  const free = EXERCISE_COLORS.find((color) => !used.has(color))
  if (free) return free
  return EXERCISE_COLORS[exercises.length % EXERCISE_COLORS.length]
}

export function monthPrefix(date = new Date()): string {
  return isoDate(date).slice(0, 7)
}

export function previousMonthPrefix(from = new Date()): string {
  const date = new Date(from.getFullYear(), from.getMonth() - 1, 1)
  return monthPrefix(date)
}

export function entriesForExerciseMonth(entries: Entry[], exerciseId: string, month: string): Entry[] {
  return entries.filter((entry) => entry.exerciseId === exerciseId && entry.date.startsWith(month))
}

export type MonthStats = {
  lowest: number | null
  average: number | null
  pb: number | null
  count: number
}

export function monthStats(entries: Entry[]): MonthStats {
  if (entries.length === 0) return { lowest: null, average: null, pb: null, count: 0 }
  const reps = entries.map((entry) => entry.reps)
  const sum = reps.reduce((a, b) => a + b, 0)
  return {
    lowest: Math.min(...reps),
    average: Math.round(sum / reps.length),
    pb: Math.max(...reps),
    count: reps.length,
  }
}

/** Min target = last month average; PB target = last month PB. */
export function targetsFromLastMonth(entries: Entry[], exerciseId: string, now = new Date()): MonthStats {
  return monthStats(entriesForExerciseMonth(entries, exerciseId, previousMonthPrefix(now)))
}

export function entryForDay(entries: Entry[], exerciseId: string, date: string): Entry | undefined {
  return entries.find((entry) => entry.exerciseId === exerciseId && entry.date === date)
}

export type DayGroup = {
  date: string
  weekday: Weekday
  exercises: Exercise[]
}

/** Group scheduled exercises by day for the current week, Mon→Sun. */
export function groupWeekByDay(exercises: Exercise[], aroundIso: string): DayGroup[] {
  return weekDates(aroundIso).map((date) => {
    const weekday = weekdayFromIso(date)
    return {
      date,
      weekday,
      exercises: exercises.filter((exercise) => exercise.days.includes(weekday)),
    }
  }).filter((group) => group.exercises.length > 0)
}

export function parsePositiveInt(raw: string): number | null {
  const cleaned = raw.trim()
  if (!cleaned) return null
  const value = Number(cleaned)
  if (!Number.isFinite(value) || value < 0 || !Number.isInteger(value)) return null
  return value
}

/** Keep only entries from the previous calendar month onward. Older rows are dropped. */
export function pruneOldEntries(entries: Entry[], now = new Date()): Entry[] {
  const cutoff = previousMonthPrefix(now)
  return entries.filter((entry) => entry.date.slice(0, 7) >= cutoff)
}

export function entriesInLastMonth(entries: Entry[], exerciseId: string, now = new Date()): Entry[] {
  const month = previousMonthPrefix(now)
  const current = monthPrefix(now)
  return entries
    .filter((entry) => entry.exerciseId === exerciseId && (entry.date.startsWith(month) || entry.date.startsWith(current)))
    .slice()
    .sort((a, b) => (a.date < b.date ? 1 : -1))
}
