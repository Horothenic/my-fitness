import { fitnessDocumentFromState, type FitnessDocument } from "./document"
import { pruneOldEntries, type Entry, type Exercise } from "./model"

const EXERCISES_KEY = "my-fitness-exercises"
const ENTRIES_KEY = "my-fitness-entries"
const MINUTES_KEY = "my-fitness-default-minutes"
const SOURCE_KEY = "my-fitness-source"
const DRIVE_FILE_KEY = "my-fitness-drive-file"
const DRIVE_BASE_KEY = "my-fitness-drive-base"
const KEEP_EMPTY_KEY = "my-fitness-keep-empty"
const FOCUS_DAY_KEY = "my-fitness-focus-day"

export type SourceId = "browser" | "drive"
export type StoredDriveFile = { id: string; name: string }

export function loadExercises(): Exercise[] {
  try {
    const raw = localStorage.getItem(EXERCISES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as Exercise[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveExercises(exercises: Exercise[]) {
  try {
    localStorage.setItem(EXERCISES_KEY, JSON.stringify(exercises))
  } catch {
    /* private window */
  }
}

export function loadEntries(): Entry[] {
  try {
    const raw = localStorage.getItem(ENTRIES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as Entry[]
    return Array.isArray(parsed) ? pruneOldEntries(parsed) : []
  } catch {
    return []
  }
}

export function saveEntries(entries: Entry[]) {
  try {
    localStorage.setItem(ENTRIES_KEY, JSON.stringify(pruneOldEntries(entries)))
  } catch {
    /* private window */
  }
}

export function loadDefaultMinutes(): number {
  try {
    const raw = localStorage.getItem(MINUTES_KEY)
    const value = Number(raw)
    if (raw && Number.isFinite(value) && value > 0) return Math.round(value)
  } catch {
    /* private window */
  }
  return 45
}

export function saveDefaultMinutes(minutes: number) {
  try {
    localStorage.setItem(MINUTES_KEY, String(minutes))
  } catch {
    /* private window */
  }
}

export function loadSource(): SourceId {
  try {
    const value = localStorage.getItem(SOURCE_KEY)
    if (value === "drive" || value === "browser") return value
  } catch {
    /* private window */
  }
  return "browser"
}

export function saveSource(source: SourceId) {
  try {
    localStorage.setItem(SOURCE_KEY, source)
  } catch {
    /* private window */
  }
}

/** Last calendar day we auto-focused Progress on (YYYY-MM-DD). */
export function loadFocusDay(): string | null {
  try {
    const value = localStorage.getItem(FOCUS_DAY_KEY)
    return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null
  } catch {
    return null
  }
}

export function saveFocusDay(day: string) {
  try {
    localStorage.setItem(FOCUS_DAY_KEY, day)
  } catch {
    /* private window */
  }
}

export function keepEmptyFitness(): boolean {
  try {
    return localStorage.getItem(KEEP_EMPTY_KEY) === "1"
  } catch {
    return false
  }
}

export function rememberEmptyFitness(empty: boolean) {
  try {
    if (empty) localStorage.setItem(KEEP_EMPTY_KEY, "1")
    else localStorage.removeItem(KEEP_EMPTY_KEY)
  } catch {
    /* private window */
  }
}

export function loadDriveFile(): StoredDriveFile | null {
  try {
    const raw = localStorage.getItem(DRIVE_FILE_KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as StoredDriveFile
    if (!data || typeof data.id !== "string" || typeof data.name !== "string") return null
    return data
  } catch {
    return null
  }
}

export function saveDriveFile(file: StoredDriveFile | null) {
  try {
    if (!file) localStorage.removeItem(DRIVE_FILE_KEY)
    else localStorage.setItem(DRIVE_FILE_KEY, JSON.stringify(file))
  } catch {
    /* private window */
  }
}

export function loadDriveBase(): string | null {
  try {
    const value = localStorage.getItem(DRIVE_BASE_KEY)
    return value && value.trim() !== "" ? value : null
  } catch {
    return null
  }
}

export function saveDriveBase(base: string | null) {
  try {
    if (!base) localStorage.removeItem(DRIVE_BASE_KEY)
    else localStorage.setItem(DRIVE_BASE_KEY, base)
  } catch {
    /* private window */
  }
}

export function saveDriveSynced(doc: FitnessDocument, file: StoredDriveFile, base: string) {
  saveExercises(doc.exercises)
  saveEntries(doc.entries)
  saveDefaultMinutes(doc.defaultMinutes)
  saveSource("drive")
  saveDriveFile(file)
  saveDriveBase(base)
}

export function currentFitnessDocument(
  exercises: Exercise[],
  entries: Entry[],
  defaultMinutes: number,
): FitnessDocument {
  return fitnessDocumentFromState({ exercises, entries, defaultMinutes })
}
