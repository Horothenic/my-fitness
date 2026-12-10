import { parseLadder, pruneOldEntries, type Entry, type Exercise, type Weekday } from "./model"

export type FitnessDocument = {
  version: 1
  exercises: Exercise[]
  entries: Entry[]
  defaultMinutes: number
  updatedAt: string
}

export function emptyFitnessDocument(): FitnessDocument {
  return { version: 1, exercises: [], entries: [], defaultMinutes: 45, updatedAt: "" }
}

export function fitnessDocumentFromState(input: {
  exercises: Exercise[]
  entries: Entry[]
  defaultMinutes: number
  updatedAt?: string
}): FitnessDocument {
  return {
    version: 1,
    exercises: input.exercises,
    entries: pruneOldEntries(input.entries),
    defaultMinutes: input.defaultMinutes > 0 ? Math.round(input.defaultMinutes) : 45,
    updatedAt: input.updatedAt ?? "",
  }
}

export function withUpdatedAt(doc: FitnessDocument, when = new Date()): FitnessDocument {
  return { ...doc, updatedAt: when.toISOString() }
}

/** Three-way merge so concurrent edits on different devices keep both sides' changes. */
export function mergeFitnessDocuments(base: FitnessDocument, local: FitnessDocument, remote: FitnessDocument): FitnessDocument {
  return {
    version: 1,
    exercises: mergeById(base.exercises, local.exercises, remote.exercises),
    entries: pruneOldEntries(mergeById(base.entries, local.entries, remote.entries)),
    defaultMinutes: mergeDefaultMinutes(base.defaultMinutes, local.defaultMinutes, remote.defaultMinutes),
    updatedAt: newerStamp(local.updatedAt, remote.updatedAt),
  }
}

export function serializeFitness(doc: FitnessDocument): string {
  return `${JSON.stringify(
    {
      version: 1,
      exercises: doc.exercises,
      entries: pruneOldEntries(doc.entries),
      defaultMinutes: doc.defaultMinutes,
      updatedAt: doc.updatedAt ?? "",
    },
    null,
    2,
  )}\n`
}

/** Compare without updatedAt so a fresh stamp alone is not a divergence. */
export function serializeFitnessComparable(doc: FitnessDocument): string {
  return serializeFitness({ ...doc, updatedAt: "" })
}

function isWeekday(value: unknown): value is Weekday {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 6
}

export function parseFitnessDocument(raw: string): FitnessDocument | null {
  try {
    if (raw.trim() === "") return emptyFitnessDocument()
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
          .map((item) => {
            const ladder = parseLadder((item as { ladder?: unknown }).ladder)
            return {
              id: item.id,
              exerciseId: item.exerciseId,
              date: item.date,
              reps: Math.max(0, Math.round(item.reps)),
              minutes: Math.max(0, Math.round(item.minutes)),
              ...(ladder ? { ladder } : {}),
            }
          })
      : []
    const defaultMinutes =
      typeof data.defaultMinutes === "number" && Number.isFinite(data.defaultMinutes) && data.defaultMinutes > 0
        ? Math.round(data.defaultMinutes)
        : 45
    const updatedAt = typeof data.updatedAt === "string" ? data.updatedAt : ""
    return {
      version: 1,
      exercises,
      entries: pruneOldEntries(entries),
      defaultMinutes,
      updatedAt,
    }
  } catch {
    return null
  }
}

export function fitnessHasData(doc: FitnessDocument): boolean {
  return doc.exercises.length > 0 || doc.entries.length > 0
}

function mergeDefaultMinutes(base: number, local: number, remote: number): number {
  if (local === remote) return local
  if (local === base) return remote
  if (remote === base) return local
  return local
}

function mergeById<T extends { id: string }>(base: T[], local: T[], remote: T[]): T[] {
  const baseMap = indexById(base)
  const localMap = indexById(local)
  const remoteMap = indexById(remote)
  const ids = new Set([...baseMap.keys(), ...localMap.keys(), ...remoteMap.keys()])
  const merged: T[] = []
  for (const id of ids) {
    const baseItem = baseMap.get(id)
    const localItem = localMap.get(id)
    const remoteItem = remoteMap.get(id)
    if (localItem && remoteItem) {
      if (stableEqual(localItem, remoteItem) || !baseItem || stableEqual(baseItem, remoteItem)) merged.push(localItem)
      else if (stableEqual(baseItem, localItem)) merged.push(remoteItem)
      else merged.push(localItem)
      continue
    }
    if (localItem && !remoteItem) {
      if (!baseItem || !stableEqual(baseItem, localItem)) merged.push(localItem)
      continue
    }
    if (!localItem && remoteItem) {
      if (!baseItem || !stableEqual(baseItem, remoteItem)) merged.push(remoteItem)
    }
  }
  return merged
}

function indexById<T extends { id: string }>(items: T[]): Map<string, T> {
  const map = new Map<string, T>()
  for (const item of items) map.set(item.id, item)
  return map
}

function stableEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

function newerStamp(left: string, right: string): string {
  if (!left) return right
  if (!right) return left
  return left >= right ? left : right
}
