/** 0 = Monday … 6 = Sunday (training week). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

export type Exercise = {
  id: string
  name: string
  color: string
  /** Days this exercise is scheduled. */
  days: Weekday[]
}

/** Full ladder goal shown as 5/5 — beginners often stop earlier (e.g. 2/2). */
export const LADDER_GOAL = 5
export type LadderMark = 1 | 2 | 3 | 4 | 5

export type Entry = {
  id: string
  exerciseId: string
  date: string
  reps: number
  minutes: number
  /** How far you got in the 1/1…5/5 ladder (optional on older entries). */
  ladder?: LadderMark
}

export function formatLadder(ladder: LadderMark): string {
  return `${ladder}/${ladder}`
}

export function parseLadder(value: unknown): LadderMark | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined
  const n = Math.round(value)
  if (n < 1 || n > LADDER_GOAL) return undefined
  return n as LadderMark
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
  "#6CB6FF",
  "#B083F0",
  "#DB61A2",
  "#3FB950",
] as const

export function newId(): string {
  return crypto.randomUUID()
}

/** Pleasant mid-sat color for markers / the color wheel — not neon, not muddy. */
export function randomNiceColor(avoid: Iterable<string> = []): string {
  const used = new Set(avoid)
  const free = EXERCISE_COLORS.filter((color) => !used.has(color))
  if (free.length > 0) return free[Math.floor(Math.random() * free.length)]
  const h = Math.floor(Math.random() * 360)
  const s = 0.48 + Math.random() * 0.32
  const v = 0.68 + Math.random() * 0.22
  return hsvToHex(h, s, v)
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = v - c
  let r = 0
  let g = 0
  let b = 0
  if (h < 60) [r, g, b] = [c, x, 0]
  else if (h < 120) [r, g, b] = [x, c, 0]
  else if (h < 180) [r, g, b] = [0, c, x]
  else if (h < 240) [r, g, b] = [0, x, c]
  else if (h < 300) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  const toHex = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, "0")
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase()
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
  return randomNiceColor(exercises.map((exercise) => exercise.color))
}

export function monthPrefix(date = new Date()): string {
  return isoDate(date).slice(0, 7)
}

export function previousMonthPrefix(from = new Date()): string {
  const date = new Date(from.getFullYear(), from.getMonth() - 1, 1)
  return monthPrefix(date)
}

/** Oldest calendar day still kept in history. */
export function retainedDateMin(now = new Date()): string {
  return `${previousMonthPrefix(now)}-01`
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  return isoDate(new Date(`${value}T12:00:00`)) === value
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

/** Exercises scheduled on a calendar day, in routine order. */
export function exercisesForDate(exercises: Exercise[], iso: string): Exercise[] {
  const weekday = weekdayFromIso(iso)
  return exercises.filter((exercise) => exercise.days.includes(weekday))
}

/** Group scheduled exercises by day for the current week, Mon→Sun. */
export function groupWeekByDay(exercises: Exercise[], aroundIso: string): DayGroup[] {
  return weekDates(aroundIso).map((date) => {
    const weekday = weekdayFromIso(date)
    return {
      date,
      weekday,
      exercises: exercisesForDate(exercises, date),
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
