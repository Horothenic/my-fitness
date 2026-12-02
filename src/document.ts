import { pruneOldEntries, type Entry, type Exercise, type Weekday } from "./model"

export type FitnessDocument = {
  version: 1
  exercises: Exercise[]
  entries: Entry[]
  defaultMinutes: number
}

export function emptyFitnessDocument(): FitnessDocument {
  return { version: 1, exercises: [], entries: [], defaultMinutes: 45 }
}

export function fitnessDocumentFromState(input: {
  exercises: Exercise[]
  entries: Entry[]
  defaultMinutes: number
}): FitnessDocument {
  return {
    version: 1,
    exercises: input.exercises,
    entries: pruneOldEntries(input.entries),
    defaultMinutes: input.defaultMinutes > 0 ? Math.round(input.defaultMinutes) : 45,
  }
}

export function serializeFitness(doc: FitnessDocument): string {
  return `${JSON.stringify(
    {
      version: 1,
      exercises: doc.exercises,
      entries: pruneOldEntries(doc.entries),
      defaultMinutes: doc.defaultMinutes,
    },
    null,
    2,
  )}\n`
}

function isWeekday(value: unknown): value is Weekday {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 6
}

export function parseFitnessDocument(raw: string): FitnessDocument | null {
  try {
    const data = JSON.parse(raw) as Partial<FitnessDocument>
    if (!data || typeof data !== "object") return null
    const exercises = Array.isArray(data.exercises)
      ? data.exercises
          .filter(
            (item): item is Exercise =>
              !!item &&
              typeof item.id === "string" &&
              typeof item.name === "string" &&
              typeof item.color === "string" &&
              Array.isArray(item.days),
          )
          .map((item) => ({
            id: item.id,
            name: item.name,
            color: item.color,
            days: item.days.filter(isWeekday).sort() as Weekday[],
          }))
          .filter((item) => item.days.length > 0)
      : []
    const entries = Array.isArray(data.entries)
      ? data.entries
          .filter(
            (item): item is Entry =>
              !!item &&
              typeof item.id === "string" &&
              typeof item.exerciseId === "string" &&
              typeof item.date === "string" &&
              typeof item.reps === "number" &&
              typeof item.minutes === "number",
          )
          .map((item) => ({
            id: item.id,
            exerciseId: item.exerciseId,
            date: item.date,
            reps: Math.max(0, Math.round(item.reps)),
            minutes: Math.max(0, Math.round(item.minutes)),
          }))
      : []
    const defaultMinutes =
      typeof data.defaultMinutes === "number" && Number.isFinite(data.defaultMinutes) && data.defaultMinutes > 0
        ? Math.round(data.defaultMinutes)
        : 45
    return {
      version: 1,
      exercises,
      entries: pruneOldEntries(entries),
      defaultMinutes,
    }
  } catch {
    return null
  }
}

export function fitnessHasData(doc: FitnessDocument): boolean {
  return doc.exercises.length > 0 || doc.entries.length > 0
}
