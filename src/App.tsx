import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import {
  emptyFitnessDocument,
  fitnessDocumentFromState,
  fitnessHasData,
  parseFitnessDocument,
  serializeFitness,
  serializeFitnessComparable,
  type FitnessDocument,
} from "./document"
import {
  claimDriveSessionFromUrl,
  clearDriveToken,
  commitDriveFitness,
  currentDriveToken,
  driveConfigured,
  driveErrorMessage,
  driveNeedsSignIn,
  driveSignInCancelled,
  driveTokenForSave,
  driveTokenFresh,
  ensureDriveToken,
  hasDriveSession,
  loadGoogleIdentity,
  openDriveFitness,
  requestDriveToken,
  type DriveSync,
} from "./drive"
import { CheckIcon, PlusIcon, RefreshIcon, SettingsIcon } from "./Icons"
import {
  keepEmptyFitness,
  loadDefaultMinutes,
  loadDriveBase,
  loadDriveFile,
  loadEntries,
  loadExercises,
  loadFocusDay,
  loadSource,
  rememberEmptyFitness,
  saveDefaultMinutes,
  saveDriveBase,
  saveDriveFile,
  saveDriveSynced,
  saveEntries,
  saveExercises,
  saveFocusDay,
  saveSource,
  type SourceId,
  type StoredDriveFile,
} from "./localStore"
import { Logo } from "./Logo"
import {
  entriesInLastMonth,
  entryForDay,
  exercisesForDate,
  formatGroupDay,
  formatLadder,
  formatShortToolbarDate,
  formatToolbarDate,
  groupWeekByDay,
  isIsoDate,
  isoDate,
  LADDER_GOAL,
  newId,
  nextExerciseColor,
  parsePositiveInt,
  pruneOldEntries,
  retainedDateMin,
  targetsFromLastMonth,
  WEEKDAY_LABELS,
  WEEKDAY_NAMES,
  type Entry,
  type Exercise,
  type LadderMark,
  type Weekday,
} from "./model"
import { ColorDialog } from "./Pickers"
import { usePopupExit } from "./popupExit"
import { sampleEntries, sampleExercises } from "./sample"
import { Settings } from "./Settings"
import { rememberTheme, storedTheme, type ThemeName } from "./theme"

function bootstrapExercises(): Exercise[] {
  const stored = loadExercises()
  if (stored.length > 0) return stored
  // Cleared on purpose, or Drive source — never reseed the demo.
  if (keepEmptyFitness() || loadSource() === "drive") return []
  const sample = sampleExercises()
  saveExercises(sample)
  rememberEmptyFitness(false)
  return sample
}

function bootstrapEntries(exercises: Exercise[]): Entry[] {
  const stored = pruneOldEntries(loadEntries())
  if (stored.length > 0) {
    saveEntries(stored)
    return stored
  }
  if (exercises.length === 0 || keepEmptyFitness() || loadSource() === "drive") return []
  const sample = pruneOldEntries(sampleEntries(exercises))
  saveEntries(sample)
  return sample
}

export function App() {
  const [theme, setTheme] = useState<ThemeName>(storedTheme)
  const [pane, setPane] = useState<"week" | "progress">("week")
  const [exercises, setExercises] = useState<Exercise[]>(() => bootstrapExercises())
  const [entries, setEntries] = useState<Entry[]>(() => {
    const current = loadExercises()
    return bootstrapEntries(current.length ? current : bootstrapExercises())
  })
  const [defaultMinutes, setDefaultMinutes] = useState(loadDefaultMinutes)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [source, setSource] = useState<SourceId>(loadSource)
  const [driveFileName, setDriveFileName] = useState<string | null>(() => loadDriveFile()?.name ?? null)
  const [connectingDrive, setConnectingDrive] = useState(false)
  const [driveNote, setDriveNote] = useState("")
  const [driveBanner, setDriveBanner] = useState<{ kind: "conflict" | "signin" | "error"; message: string } | null>(null)
  const [driveConnectChoice, setDriveConnectChoice] = useState<{ token: string; gen: number } | null>(null)
  const [adding, setAdding] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [logging, setLogging] = useState<{ exercise: Exercise; date: string } | null>(null)
  const [editing, setEditing] = useState<{ exercise: Exercise; entry: Entry } | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Exercise | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [today, setToday] = useState(() => isoDate(new Date()))
  const [toolbarDate, setToolbarDate] = useState(() => formatToolbarDate(new Date()))
  const [toolbarShort, setToolbarShort] = useState(() => formatShortToolbarDate(new Date()))
  const deletePopup = usePopupExit(() => setPendingDelete(null))

  const sourceRef = useRef(source)
  const driveFileRef = useRef<StoredDriveFile | null>(loadDriveFile())
  const driveBaseRef = useRef<string | null>(loadDriveBase())
  const updatedAtRef = useRef(
    (() => {
      const base = loadDriveBase()
      if (!base) return ""
      return parseFitnessDocument(base)?.updatedAt ?? ""
    })(),
  )
  const pendingDriveDoc = useRef<FitnessDocument | null>(null)
  const conflictRef = useRef(false)
  const saveGen = useRef(0)
  const connectGen = useRef(0)
  const skipNextUpload = useRef(false)
  const refreshingRef = useRef(false)

  function currentDocument(): FitnessDocument {
    return fitnessDocumentFromState({
      exercises,
      entries,
      defaultMinutes,
      updatedAt: updatedAtRef.current,
    })
  }

  function storedDocument(): FitnessDocument {
    return fitnessDocumentFromState({
      exercises: loadExercises(),
      entries: loadEntries(),
      defaultMinutes: loadDefaultMinutes(),
      updatedAt: updatedAtRef.current,
    })
  }

  useEffect(() => {
    sourceRef.current = source
  }, [source])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "light" ? "#f6f8fa" : "#24292F")
    rememberTheme(theme)
  }, [theme])

  useEffect(() => {
    saveExercises(exercises)
    rememberEmptyFitness(exercises.length === 0)
    if (exercises.length === 0 && entries.length > 0) setEntries([])
  }, [exercises])

  useEffect(() => {
    const pruned = pruneOldEntries(entries)
    if (pruned.length !== entries.length) {
      setEntries(pruned)
      return
    }
    saveEntries(entries)
  }, [entries])

  useEffect(() => {
    saveDefaultMinutes(defaultMinutes)
  }, [defaultMinutes])

  function applyDocument(doc: FitnessDocument) {
    skipNextUpload.current = true
    rememberEmptyFitness(doc.exercises.length === 0)
    updatedAtRef.current = doc.updatedAt ?? ""
    setExercises(doc.exercises)
    setEntries(pruneOldEntries(doc.entries))
    setDefaultMinutes(doc.defaultMinutes)
  }

  function syncCalendarDay(_list: Exercise[] = exercises) {
    const now = new Date()
    const day = isoDate(now)
    setToday(day)
    setToolbarDate(formatToolbarDate(now))
    setToolbarShort(formatShortToolbarDate(now))
    // Remember the calendar day; Progress stays on overview until the user opens an exercise.
    if (loadFocusDay() === day) return
    saveFocusDay(day)
  }

  useEffect(() => {
    syncCalendarDay(exercises)
    // Only on first paint — refresh / Drive pull call syncCalendarDay explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function applyDriveSync(sync: DriveSync, browserDoc: FitnessDocument) {
    driveFileRef.current = sync.link
    setDriveFileName(sync.link.name)
    if (sync.kind === "opened") {
      driveBaseRef.current = sync.base
      conflictRef.current = false
      pendingDriveDoc.current = null
      setDriveBanner(null)
      applyDocument(sync.document)
      saveDriveSynced(sync.document, sync.link, sync.base)
      return
    }
    if (sync.kind === "in-sync") {
      const doc = sync.document ?? browserDoc
      driveBaseRef.current = sync.base
      conflictRef.current = false
      pendingDriveDoc.current = null
      setDriveBanner(null)
      applyDocument(doc)
      saveDriveSynced(doc, sync.link, sync.base)
      return
    }
    conflictRef.current = true
    pendingDriveDoc.current = sync.document
    saveDriveFile(sync.link)
    setDriveBanner({ kind: "conflict", message: "This browser and Google Drive both have changes." })
  }

  async function pullFromDrive(options?: { manual?: boolean; retrySignIn?: boolean }) {
    const manual = options?.manual ?? false
    const retrySignIn = options?.retrySignIn ?? false
    if (sourceRef.current !== "drive") return
    if (conflictRef.current && !manual) return
    try {
      const token = await ensureDriveToken(retrySignIn)
      if (!token || sourceRef.current !== "drive") {
        // Soft wake: only ask for login when the Worker session is actually gone.
        if (!token && retrySignIn && !hasDriveSession()) {
          setDriveBanner({ kind: "signin", message: "Sign in to Google Drive to update this routine." })
        }
        return
      }
      const doc = storedDocument()
      const sync = await openDriveFitness(token, doc, driveFileRef.current, driveBaseRef.current)
      if (sourceRef.current !== "drive" || conflictRef.current) return
      applyDriveSync(sync, doc)
    } catch (error) {
      if (driveNeedsSignIn(error)) {
        if (!hasDriveSession()) {
          clearDriveToken()
          if (retrySignIn || manual) {
            setDriveBanner({ kind: "signin", message: "Sign in to Google Drive to update this routine." })
          }
        } else if (manual) {
          setDriveBanner({ kind: "signin", message: "Sign in to Google Drive to update this routine." })
        }
      } else if ((manual || retrySignIn) && (currentDriveToken() || hasDriveSession())) {
        if (manual) {
          setDriveBanner({ kind: "error", message: driveErrorMessage(error, "Could not update from Google Drive.") })
        }
      }
    }
  }

  async function refreshFromSource() {
    if (refreshingRef.current || connectingDrive) return
    refreshingRef.current = true
    setRefreshing(true)
    try {
      if (sourceRef.current === "drive") {
        await pullFromDrive({ manual: true, retrySignIn: true })
        syncCalendarDay(loadExercises())
      } else {
        const nextExercises = loadExercises()
        setExercises(nextExercises)
        setEntries(loadEntries())
        setDefaultMinutes(loadDefaultMinutes())
        syncCalendarDay(nextExercises)
      }
    } finally {
      refreshingRef.current = false
      setRefreshing(false)
    }
  }

  useEffect(() => {
    void claimDriveSessionFromUrl()
    if (driveConfigured()) void loadGoogleIdentity().catch(() => undefined)
    if (loadSource() !== "drive") return
    const gen = ++connectGen.current
    void (async () => {
      const token = await ensureDriveToken(true)
      if (connectGen.current !== gen || sourceRef.current !== "drive") return
      if (!token) {
        if (!hasDriveSession()) {
          setDriveBanner({ kind: "signin", message: "Sign in to Google Drive to update this routine." })
        }
        return
      }
      try {
        const doc = storedDocument()
        const sync = await openDriveFitness(token, doc, driveFileRef.current, driveBaseRef.current)
        if (connectGen.current !== gen || sourceRef.current !== "drive") return
        applyDriveSync(sync, doc)
      } catch (error) {
        if (driveNeedsSignIn(error) && !hasDriveSession()) {
          clearDriveToken()
          setDriveBanner({ kind: "signin", message: "Sign in to Google Drive to update this routine." })
        }
      }
    })()
  }, [])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible") return
      if (sourceRef.current !== "drive") return
      // Soft wake: renew silently when possible; only escalate if the session is gone.
      void pullFromDrive({ retrySignIn: !driveTokenFresh() })
    }
    document.addEventListener("visibilitychange", onVisible)
    window.addEventListener("focus", onVisible)
    return () => {
      document.removeEventListener("visibilitychange", onVisible)
      window.removeEventListener("focus", onVisible)
    }
  }, [])

  useEffect(() => {
    if (source !== "drive") return
    if (skipNextUpload.current) {
      skipNextUpload.current = false
      return
    }
    if (conflictRef.current) return
    const gen = ++saveGen.current
    const timer = window.setTimeout(() => {
      void (async () => {
        const link = driveFileRef.current
        if (!link || sourceRef.current !== "drive") return
        const token = await driveTokenForSave()
        if (!token || saveGen.current !== gen || sourceRef.current !== "drive") {
          if (!token && !hasDriveSession()) {
            setDriveBanner({ kind: "signin", message: "Sign in to Google Drive to save changes." })
          }
          return
        }
        const doc = fitnessDocumentFromState({
          exercises,
          entries,
          defaultMinutes,
          updatedAt: updatedAtRef.current,
        })
        try {
          const committed = await commitDriveFitness(token, link, doc, driveBaseRef.current)
          if (saveGen.current !== gen || sourceRef.current !== "drive") return
          driveBaseRef.current = committed.base
          updatedAtRef.current = committed.document.updatedAt
          if (serializeFitnessComparable(doc) !== serializeFitnessComparable(committed.document)) {
            applyDocument(committed.document)
          } else {
            updatedAtRef.current = committed.document.updatedAt
          }
          saveDriveSynced(committed.document, link, committed.base)
          setDriveBanner(null)
        } catch (error) {
          if (driveNeedsSignIn(error)) {
            if (!hasDriveSession()) clearDriveToken()
            setDriveBanner({ kind: "signin", message: "Sign in to Google Drive to save changes." })
          } else {
            setDriveBanner({ kind: "error", message: driveErrorMessage(error, "Could not save to Google Drive.") })
          }
        }
      })()
    }, 700)
    return () => window.clearTimeout(timer)
  }, [exercises, entries, defaultMinutes, source])

  async function connectDrive() {
    if (!driveConfigured()) {
      setDriveNote("Google Drive is not configured for this build. See README.")
      return
    }
    setConnectingDrive(true)
    setDriveNote("")
    setDriveConnectChoice(null)
    const gen = ++connectGen.current
    try {
      const token = await requestDriveToken("select_account")
      if (connectGen.current !== gen) return
      if (sourceRef.current === "drive") {
        await finishDriveConnect(token, currentDocument(), gen, driveFileRef.current, driveBaseRef.current)
        return
      }
      const localDoc = currentDocument()
      if (fitnessHasData(localDoc)) {
        // Ask before uploading or wiping whatever is already in this browser.
        setConnectingDrive(false)
        setDriveConnectChoice({ token, gen })
        return
      }
      await finishDriveConnect(token, { ...emptyFitnessDocument(), defaultMinutes, updatedAt: "" }, gen)
    } catch (error) {
      if (!driveSignInCancelled(error)) {
        setDriveNote(driveErrorMessage(error, "Could not connect Google Drive."))
      }
      setConnectingDrive(false)
    }
  }

  async function finishDriveConnect(
    token: string,
    doc: FitnessDocument,
    gen: number,
    link: StoredDriveFile | null = null,
    base: string | null = null,
  ) {
    setConnectingDrive(true)
    setDriveConnectChoice(null)
    try {
      if (connectGen.current !== gen) return
      if (!fitnessHasData(doc)) rememberEmptyFitness(true)
      const sync = await openDriveFitness(token, doc, link, base)
      if (connectGen.current !== gen) return
      sourceRef.current = "drive"
      setSource("drive")
      saveSource("drive")
      applyDriveSync(sync, doc)
      setSelectedId(null)
      setSettingsOpen(false)
    } catch (error) {
      if (!driveSignInCancelled(error)) {
        setDriveNote(driveErrorMessage(error, "Could not connect Google Drive."))
      }
    } finally {
      if (connectGen.current === gen) setConnectingDrive(false)
    }
  }

  function chooseBrowser() {
    connectGen.current += 1
    sourceRef.current = "browser"
    setSource("browser")
    saveSource("browser")
    conflictRef.current = false
    pendingDriveDoc.current = null
    setDriveBanner(null)
    setDriveNote("")
  }

  function signOutDrive() {
    connectGen.current += 1
    clearDriveToken()
    driveFileRef.current = null
    driveBaseRef.current = null
    saveDriveFile(null)
    saveDriveBase(null)
    chooseBrowser()
    setDriveFileName(null)
  }

  async function keepLocalConflict() {
    const link = driveFileRef.current
    if (!link) return
    try {
      const token = currentDriveToken() ?? (await requestDriveToken("select_account"))
      const doc = currentDocument()
      const committed = await commitDriveFitness(token, link, doc, driveBaseRef.current)
      saveGen.current += 1
      driveBaseRef.current = committed.base
      conflictRef.current = false
      pendingDriveDoc.current = null
      applyDocument(committed.document)
      saveDriveSynced(committed.document, link, committed.base)
      setDriveBanner(null)
    } catch (error) {
      if (!driveSignInCancelled(error)) {
        setDriveBanner({ kind: "error", message: driveErrorMessage(error, "Could not keep the browser copy.") })
      }
    }
  }

  function useDriveConflict() {
    const pending = pendingDriveDoc.current
    const link = driveFileRef.current
    if (!pending || !link) return
    const base = serializeFitness(pending)
    saveGen.current += 1
    driveBaseRef.current = base
    conflictRef.current = false
    pendingDriveDoc.current = null
    applyDocument(pending)
    saveDriveSynced(pending, link, base)
    setDriveBanner(null)
  }

  const groups = useMemo(() => groupWeekByDay(exercises, today), [exercises, today])
  const selected = exercises.find((exercise) => exercise.id === selectedId) ?? null

  function upsertEntry(exerciseId: string, date: string, reps: number, minutes: number, ladder?: LadderMark) {
    setEntries((current) => {
      const existing = current.find((entry) => entry.exerciseId === exerciseId && entry.date === date)
      const next = existing
        ? current.map((entry) => {
            if (entry.id !== existing.id) return entry
            const updated: Entry = { ...entry, reps, minutes }
            if (ladder) updated.ladder = ladder
            else delete updated.ladder
            return updated
          })
        : [{ id: newId(), exerciseId, date, reps, minutes, ...(ladder ? { ladder } : {}) }, ...current]
      return pruneOldEntries(next)
    })
  }

  function updateEntry(id: string, date: string, reps: number, minutes: number, ladder?: LadderMark): string | null {
    if (!isIsoDate(date) || date < retainedDateMin() || date > today) {
      return "Pick a day from last month through today."
    }
    const existing = entries.find((entry) => entry.id === id)
    if (!existing) return "That log is gone."
    const clash = entries.find(
      (entry) => entry.id !== id && entry.exerciseId === existing.exerciseId && entry.date === date,
    )
    if (clash) return "That day already has a log for this exercise."
    setEntries((current) =>
      pruneOldEntries(
        current.map((entry) => {
          if (entry.id !== id) return entry
          const updated: Entry = { ...entry, date, reps, minutes }
          if (ladder) updated.ladder = ladder
          else delete updated.ladder
          return updated
        }),
      ),
    )
    return null
  }

  function confirmDeleteExercise() {
    const exercise = pendingDelete
    if (!exercise) return
    setExercises((current) => current.filter((item) => item.id !== exercise.id))
    setEntries((current) => current.filter((entry) => entry.exerciseId !== exercise.id))
    setSelectedId((current) => (current === exercise.id ? null : current))
    deletePopup.finish()
  }

  return (
    <div className="app" data-pane={pane}>
      <header className="toolbar">
        <Logo />
        <span className="name">My Fitness</span>
        <span className="vdiv" />
        <span className="toolbar-date long">{toolbarDate}</span>
        <span className="toolbar-date short">{toolbarShort}</span>
        <div className="toolbar-actions">
          <button
            type="button"
            className={["menu-btn icon-btn", refreshing ? "busy" : ""].filter(Boolean).join(" ")}
            aria-label="Refresh"
            aria-busy={refreshing}
            disabled={refreshing}
            onClick={() => void refreshFromSource()}
          >
            <RefreshIcon />
          </button>
          <button
            type="button"
            className="menu-btn icon-btn"
            aria-label="Settings"
            onClick={() => setSettingsOpen(true)}
          >
            <SettingsIcon />
          </button>
        </div>
      </header>

      <div className="segment phone-segment" role="tablist" aria-label="Sections">
        <button type="button" role="tab" className={pane === "week" ? "seg on" : "seg"} onClick={() => setPane("week")}>
          Week
        </button>
        <button
          type="button"
          role="tab"
          className={pane === "progress" ? "seg on" : "seg"}
          onClick={() => {
            setSelectedId(null)
            setPane("progress")
          }}
        >
          Progress
        </button>
      </div>

      <div className="columns">
        <section className={pane === "week" ? "pane pane-week on" : "pane pane-week"}>
          <div className="pane-head">
            <div>
              <h1>Routine</h1>
              <div className="sub">Days recommend · log any exercise today</div>
            </div>
            <button type="button" className="head-plus" aria-label="Add exercise" onClick={() => setAdding(true)}>
              <PlusIcon />
            </button>
          </div>
          <div className="pane-scroll">
            {groups.length === 0 ? (
              <div className="empty">
                <p>No exercises yet. Tap + to add one and pick weekdays.</p>
              </div>
            ) : (
              <div className="entry-groups">
                {groups.map((group) => {
                  const isToday = group.date === today
                  return (
                    <section key={group.date} className="entry-group">
                      <div className={isToday ? "entry-group-head today" : "entry-group-head"}>
                        <span>{formatGroupDay(group.date, today)}</span>
                        <span className="soft">
                          {group.exercises.length} {group.exercises.length === 1 ? "exercise" : "exercises"}
                        </span>
                      </div>
                      <ul className="entry-rows">
                        {group.exercises.map((exercise) => {
                          const dayEntry = entryForDay(entries, exercise.id, group.date)
                          const todayEntry = entryForDay(entries, exercise.id, today)
                          // Log button always targets today; other-day rows stay in their group (no duplicates).
                          const logEntry = isToday ? dayEntry : todayEntry
                          const targets = targetsFromLastMonth(entries, exercise.id)
                          const hasTargets = targets.average != null && targets.pb != null
                          return (
                            <li key={`${group.date}-${exercise.id}`} className="entry-row">
                              <button
                                type="button"
                                className="row-main"
                                onClick={() => {
                                  setSelectedId(exercise.id)
                                  setPane("progress")
                                }}
                              >
                                <span className="marker" style={{ background: exercise.color }} aria-hidden="true" />
                                <div className="entry-copy">
                                  <strong>{exercise.name}</strong>
                                  {dayEntry ? (
                                    <span className="entry-note">
                                      {dayEntry.ladder ? (
                                        <>
                                          <b>{formatLadder(dayEntry.ladder)}</b>
                                          {" · "}
                                        </>
                                      ) : null}
                                      <b>{dayEntry.reps}</b> reps · <b>{dayEntry.minutes}</b> min
                                    </span>
                                  ) : hasTargets ? (
                                    <span className="targets">
                                      Min <b>{targets.average}</b>
                                      {" · "}
                                      PB <b className="pb">{targets.pb}</b>
                                      {" · "}
                                      {defaultMinutes} min
                                    </span>
                                  ) : (
                                    <span className="targets muted-copy">No records yet · {defaultMinutes} min</span>
                                  )}
                                </div>
                              </button>
                              <button
                                type="button"
                                className={[
                                  "row-plus",
                                  isToday ? "planned" : "",
                                  logEntry ? "done-btn" : "",
                                ]
                                  .filter(Boolean)
                                  .join(" ")}
                                aria-label={
                                  logEntry
                                    ? `Edit ${exercise.name} for today`
                                    : isToday
                                      ? `Add ${exercise.name} reps`
                                      : `Log ${exercise.name} for today`
                                }
                                onClick={(event) => {
                                  event.stopPropagation()
                                  setLogging({ exercise, date: today })
                                }}
                              >
                                {logEntry ? <CheckIcon /> : <PlusIcon />}
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </section>
                  )
                })}
              </div>
            )}
          </div>
        </section>

        <section className={pane === "progress" ? "pane pane-progress on" : "pane pane-progress"}>
          <ProgressPane
            exercises={exercises}
            entries={entries}
            selected={selected}
            today={today}
            defaultMinutes={defaultMinutes}
            onOpen={(id) => {
              setSelectedId(id)
              setPane("progress")
            }}
            onBack={() => setSelectedId(null)}
            onDelete={(exercise) => setPendingDelete(exercise)}
            onEdit={(entry) => {
              if (!selected) return
              setEditing({ exercise: selected, entry })
            }}
          />
        </section>
      </div>

      {driveBanner && (
        <div className={`drive-banner ${driveBanner.kind}`} role="status">
          <p>{driveBanner.message}</p>
          <div className="drive-banner-actions">
            {driveBanner.kind === "conflict" && (
              <>
                <button type="button" className="ghost-btn" onClick={() => void keepLocalConflict()}>
                  Keep browser
                </button>
                <button type="button" className="ghost-btn" onClick={useDriveConflict}>
                  Use Drive
                </button>
              </>
            )}
            {driveBanner.kind === "signin" && (
              <button type="button" className="ghost-btn" onClick={() => void connectDrive()}>
                Sign in
              </button>
            )}
            {driveBanner.kind === "error" && (
              <button type="button" className="ghost-btn" onClick={() => void pullFromDrive({ manual: true, retrySignIn: true })}>
                Retry
              </button>
            )}
          </div>
        </div>
      )}

      {settingsOpen && (
        <Settings
          theme={theme}
          onTheme={setTheme}
          source={source}
          driveDetail={source === "drive" ? (driveFileName ?? "Connected") : ""}
          driveNote={driveNote}
          connecting={connectingDrive}
          defaultMinutes={defaultMinutes}
          onMinutes={setDefaultMinutes}
          onChooseBrowser={chooseBrowser}
          onConnectDrive={() => void connectDrive()}
          onSignOut={signOutDrive}
          onResetSample={() => {
            const next = sampleExercises()
            rememberEmptyFitness(false)
            setExercises(next)
            setEntries(pruneOldEntries(sampleEntries(next)))
            setSelectedId(null)
            setSettingsOpen(false)
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {driveConnectChoice && (
        <DriveConnectChoice
          onCancel={() => {
            connectGen.current += 1
            setDriveConnectChoice(null)
            setConnectingDrive(false)
          }}
          onFresh={() =>
            void finishDriveConnect(
              driveConnectChoice.token,
              { ...emptyFitnessDocument(), defaultMinutes, updatedAt: "" },
              driveConnectChoice.gen,
            )
          }
          onUseLocal={() =>
            void finishDriveConnect(driveConnectChoice.token, currentDocument(), driveConnectChoice.gen)
          }
        />
      )}

      {adding && (
        <AddExerciseDialog
          defaultColor={nextExerciseColor(exercises)}
          onClose={() => setAdding(false)}
          onSave={(exercise) => {
            setExercises((current) => [...current, exercise])
            setAdding(false)
          }}
        />
      )}

      {logging && (
        <LogDialog
          exercise={logging.exercise}
          date={logging.date}
          today={today}
          defaultMinutes={defaultMinutes}
          existing={entryForDay(entries, logging.exercise.id, logging.date)}
          onClose={() => setLogging(null)}
          onSave={(reps, minutes, ladder) => {
            upsertEntry(logging.exercise.id, logging.date, reps, minutes, ladder)
            setLogging(null)
          }}
        />
      )}

      {editing && (
        <EditEntryDialog
          exercise={editing.exercise}
          entry={editing.entry}
          today={today}
          defaultMinutes={defaultMinutes}
          onClose={() => setEditing(null)}
          onSave={(date, reps, minutes, ladder) => {
            const error = updateEntry(editing.entry.id, date, reps, minutes, ladder)
            if (error) return error
            setEditing(null)
            return null
          }}
        />
      )}

      {pendingDelete && (
        <div className={deletePopup.leaving ? "picker leaving" : "picker"} onMouseDown={deletePopup.finish}>
          <div
            className={deletePopup.leaving ? "picker-card leaving" : "picker-card"}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-exercise-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <h2 id="delete-exercise-title">Delete this exercise?</h2>
            <p className="delete-detail">{pendingDelete.name} and its history go away.</p>
            <div className="picker-actions">
              <span />
              <div className="picker-actions-right">
                <button type="button" className="menu-btn" onClick={deletePopup.finish} autoFocus>
                  Cancel
                </button>
                <button type="button" className="text-danger" onClick={confirmDeleteExercise}>
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function LogDialog({
  exercise,
  date,
  today,
  defaultMinutes,
  existing,
  onClose,
  onSave,
}: {
  exercise: Exercise
  date: string
  today: string
  defaultMinutes: number
  existing?: Entry
  onClose: () => void
  onSave: (reps: number, minutes: number, ladder?: LadderMark) => void
}) {
  const [repsText, setRepsText] = useState(existing ? String(existing.reps) : "")
  const [minText, setMinText] = useState(String(existing?.minutes ?? defaultMinutes))
  const [ladder, setLadder] = useState<LadderMark | undefined>(existing?.ladder)
  const popup = usePopupExit(onClose)
  const ladderOptions = Array.from({ length: LADDER_GOAL }, (_, index) => (index + 1) as LadderMark)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      event.stopImmediatePropagation()
      popup.finish()
    }
    document.addEventListener("keydown", onKey, true)
    return () => document.removeEventListener("keydown", onKey, true)
  }, [popup.finish])

  function submit(event: FormEvent) {
    event.preventDefault()
    const reps = parsePositiveInt(repsText)
    const minutes = parsePositiveInt(minText) ?? defaultMinutes
    if (reps === null) return
    onSave(reps, minutes, ladder)
  }

  return (
    <div className={popup.leaving ? "picker leaving" : "picker"} onMouseDown={popup.finish}>
      <form
        className={popup.leaving ? "picker-card form-card leaving" : "picker-card form-card"}
        role="dialog"
        aria-modal="true"
        aria-label={exercise.name}
        onSubmit={submit}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="log-title">
          <span className="marker wide" style={{ background: exercise.color }} aria-hidden="true" />
          <h2>{exercise.name}</h2>
        </div>
        <p className="lead">
          {date === today ? "Today" : date} · numbers update Progress right away.
        </p>
        <div className="field ladder-field">
          <span>Ladder · goal {LADDER_GOAL}/{LADDER_GOAL}</span>
          <div className="ladder-toggles" role="group" aria-label="Ladder mark">
            {ladderOptions.map((mark) => (
              <button
                key={mark}
                type="button"
                className={ladder === mark ? "ladder-chip on" : "ladder-chip"}
                aria-pressed={ladder === mark}
                onClick={() => setLadder((current) => (current === mark ? undefined : mark))}
              >
                {formatLadder(mark)}
              </button>
            ))}
          </div>
          <span className="ladder-hint">New to it? Logging 2/2 is fine — work up to 5/5.</span>
        </div>
        <div className="log-fields">
          <label className="field">
            <span>Reps</span>
            <input
              inputMode="numeric"
              value={repsText}
              onChange={(event) => setRepsText(event.target.value)}
              placeholder="0"
              autoFocus
            />
          </label>
          <label className="field">
            <span>Minutes</span>
            <input inputMode="numeric" value={minText} onChange={(event) => setMinText(event.target.value)} />
          </label>
        </div>
        <div className="picker-actions">
          <span />
          <div className="picker-actions-right">
            <button type="button" className="menu-btn" onClick={popup.finish}>
              Cancel
            </button>
            <button type="submit" className="save-btn" disabled={parsePositiveInt(repsText) === null}>
              Save
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}

function EditEntryDialog({
  exercise,
  entry,
  today,
  defaultMinutes,
  onClose,
  onSave,
}: {
  exercise: Exercise
  entry: Entry
  today: string
  defaultMinutes: number
  onClose: () => void
  onSave: (date: string, reps: number, minutes: number, ladder?: LadderMark) => string | null
}) {
  const [date, setDate] = useState(entry.date)
  const [repsText, setRepsText] = useState(String(entry.reps))
  const [minText, setMinText] = useState(String(entry.minutes))
  const [ladder, setLadder] = useState<LadderMark | undefined>(entry.ladder)
  const [error, setError] = useState<string | null>(null)
  const popup = usePopupExit(onClose)
  const ladderOptions = Array.from({ length: LADDER_GOAL }, (_, index) => (index + 1) as LadderMark)
  const minDate = retainedDateMin()

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      event.stopImmediatePropagation()
      popup.finish()
    }
    document.addEventListener("keydown", onKey, true)
    return () => document.removeEventListener("keydown", onKey, true)
  }, [popup.finish])

  function submit(event: FormEvent) {
    event.preventDefault()
    const reps = parsePositiveInt(repsText)
    const minutes = parsePositiveInt(minText) ?? defaultMinutes
    if (reps === null) return
    const nextError = onSave(date, reps, minutes, ladder)
    if (nextError) setError(nextError)
  }

  return (
    <div className={popup.leaving ? "picker leaving" : "picker"} onMouseDown={popup.finish}>
      <form
        className={popup.leaving ? "picker-card form-card leaving" : "picker-card form-card"}
        role="dialog"
        aria-modal="true"
        aria-label={`Edit ${exercise.name}`}
        onSubmit={submit}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="log-title">
          <span className="marker wide" style={{ background: exercise.color }} aria-hidden="true" />
          <h2>{exercise.name}</h2>
        </div>
        <p className="lead">Change the day or the numbers. Progress uses the new date right away.</p>
        <label className="field">
          <span>Day</span>
          <input
            type="date"
            value={date}
            min={minDate}
            max={today}
            onChange={(event) => {
              setDate(event.target.value)
              setError(null)
            }}
          />
        </label>
        <div className="field ladder-field">
          <span>Ladder · goal {LADDER_GOAL}/{LADDER_GOAL}</span>
          <div className="ladder-toggles" role="group" aria-label="Ladder mark">
            {ladderOptions.map((mark) => (
              <button
                key={mark}
                type="button"
                className={ladder === mark ? "ladder-chip on" : "ladder-chip"}
                aria-pressed={ladder === mark}
                onClick={() => setLadder((current) => (current === mark ? undefined : mark))}
              >
                {formatLadder(mark)}
              </button>
            ))}
          </div>
        </div>
        <div className="log-fields">
          <label className="field">
            <span>Reps</span>
            <input
              inputMode="numeric"
              value={repsText}
              onChange={(event) => setRepsText(event.target.value)}
              placeholder="0"
            />
          </label>
          <label className="field">
            <span>Minutes</span>
            <input inputMode="numeric" value={minText} onChange={(event) => setMinText(event.target.value)} />
          </label>
        </div>
        {error ? <p className="form-error">{error}</p> : null}
        <div className="picker-actions">
          <span />
          <div className="picker-actions-right">
            <button type="button" className="menu-btn" onClick={popup.finish}>
              Cancel
            </button>
            <button
              type="submit"
              className="save-btn"
              disabled={parsePositiveInt(repsText) === null || !isIsoDate(date)}
            >
              Save
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}

function ProgressPane({
  exercises,
  entries,
  selected,
  today,
  defaultMinutes,
  onOpen,
  onBack,
  onDelete,
  onEdit,
}: {
  exercises: Exercise[]
  entries: Entry[]
  selected: Exercise | null
  today: string
  defaultMinutes: number
  onOpen: (id: string) => void
  onBack: () => void
  onDelete: (exercise: Exercise) => void
  onEdit: (entry: Entry) => void
}) {
  if (!selected) {
    return (
      <ProgressOverview
        exercises={exercises}
        entries={entries}
        today={today}
        defaultMinutes={defaultMinutes}
        onOpen={onOpen}
      />
    )
  }

  const stats = targetsFromLastMonth(entries, selected.id)
  const history = entriesInLastMonth(entries, selected.id)
  const chart = history.slice().reverse()
  const maxReps = Math.max(1, ...chart.map((entry) => entry.reps))

  return (
    <>
      <div className="pane-head progress-head">
        <div className="progress-title">
          <button type="button" className="back-btn" aria-label="Back to overview" onClick={onBack}>
            ‹
          </button>
          <span className="marker wide" style={{ background: selected.color }} aria-hidden="true" />
          <div>
            <h1>{selected.name}</h1>
            <div className="sub">
              {selected.days.map((day) => WEEKDAY_NAMES[day].slice(0, 3)).join(" · ")} · {defaultMinutes} min
            </div>
          </div>
        </div>
      </div>
      <div className="pane-scroll">
        <div className="explain">
          From <strong>last month</strong>: average → <strong>min target</strong>, best → <strong>PB target</strong>. History
          keeps one month back.
        </div>

        {stats.average == null ? (
          <div className="block">
            <h2>Last month</h2>
            <p className="muted">No records yet for this exercise. Log today to start building targets.</p>
          </div>
        ) : (
          <>
            <div className="stats">
              <div className="stat">
                <div className="k">Lowest</div>
                <div className="v">{stats.lowest}</div>
                <div className="u">last month</div>
              </div>
              <div className="stat">
                <div className="k">Average</div>
                <div className="v">{stats.average}</div>
                <div className="u">→ min target</div>
              </div>
              <div className="stat goal">
                <div className="k">PB</div>
                <div className="v">{stats.pb}</div>
                <div className="u">→ real target</div>
              </div>
            </div>

            <div className="block">
              <h2>Your targets now</h2>
              <div className="target-row">
                <span className="label">Time</span>
                <span className="val">{defaultMinutes} min</span>
              </div>
              <div className="target-row">
                <span className="label">Min</span>
                <span className="val">{stats.average} reps</span>
              </div>
              <div className="target-row pb">
                <span className="label">PB</span>
                <span className="val">{stats.pb} reps</span>
              </div>
            </div>
          </>
        )}

        <div className="block">
          <h2>Recent reps</h2>
          {chart.length === 0 ? (
            <p className="muted">No entries yet — tap + on today’s row.</p>
          ) : (
            <>
              <div className="chart" aria-hidden="true">
                {chart.map((entry) => (
                  <div
                    key={entry.id}
                    className={entry.reps === stats.pb ? "bar best" : "bar"}
                    style={{ height: `${Math.max(8, (entry.reps / maxReps) * 100)}%` }}
                    title={`${entry.date}: ${entry.reps}`}
                  />
                ))}
              </div>
              <div className="axis">
                <span>{chart[0]?.date.slice(5)}</span>
                <span>{chart[chart.length - 1]?.date.slice(5)}</span>
              </div>
            </>
          )}
        </div>

        <div className="history-head">
          <h2>History · 1 month</h2>
          <p className="history-hint">Edit a log to move its day or fix the numbers.</p>
        </div>
        <ul className="history">
          {history.map((entry) => (
            <li key={entry.id}>
              <span className="h-date">{entry.date.slice(5)}</span>
              <div className="h-main">
                {entry.ladder ? <span className="ladder-mark">{formatLadder(entry.ladder)}</span> : null}
                {entry.reps} reps
                {stats.pb === entry.reps ? <span className="badge">PB</span> : null}
                <small>{entry.minutes} min</small>
              </div>
              <span className="vs">
                {stats.average == null ? (
                  "—"
                ) : (
                  <>
                    vs min{" "}
                    <b className={entry.reps >= stats.average ? "ok" : "miss"}>
                      {entry.reps >= stats.average ? "+" : ""}
                      {entry.reps - stats.average}
                    </b>
                  </>
                )}
              </span>
              <button type="button" className="history-edit" onClick={() => onEdit(entry)}>
                Edit
              </button>
            </li>
          ))}
        </ul>

        <button type="button" className="danger-btn" onClick={() => onDelete(selected)}>
          Delete exercise
        </button>
      </div>
    </>
  )
}

function ProgressOverview({
  exercises,
  entries,
  today,
  defaultMinutes,
  onOpen,
}: {
  exercises: Exercise[]
  entries: Entry[]
  today: string
  defaultMinutes: number
  onOpen: (id: string) => void
}) {
  const todayIds = new Set(exercisesForDate(exercises, today).map((exercise) => exercise.id))

  if (exercises.length === 0) {
    return (
      <>
        <div className="pane-head">
          <div>
            <h1>Progress</h1>
            <div className="sub">All exercises · tap one for history</div>
          </div>
        </div>
        <div className="pane-scroll">
          <div className="empty">
            <p>Add an exercise to see progress.</p>
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      <div className="pane-head">
        <div>
          <h1>Progress</h1>
          <div className="sub">All exercises · tap one for history</div>
        </div>
      </div>
      <div className="pane-scroll">
        <ul className="progress-list">
          {exercises.map((exercise) => {
            const history = entriesInLastMonth(entries, exercise.id)
            const stats = targetsFromLastMonth(entries, exercise.id)
            const last = history[0]
            const spark = history.slice(0, 5).reverse()
            const maxReps = Math.max(1, ...spark.map((entry) => entry.reps))
            const isToday = todayIds.has(exercise.id)
            return (
              <li key={exercise.id}>
                <button type="button" className="progress-row" onClick={() => onOpen(exercise.id)}>
                  <span className="marker" style={{ background: exercise.color }} aria-hidden="true" />
                  <span className="progress-copy">
                    <strong>
                      {exercise.name}
                      {isToday ? <span className="today-pill">Today</span> : null}
                    </strong>
                    <span className="progress-meta">
                      {last ? (
                        <>
                          {last.ladder ? (
                            <>
                              Last <b>{formatLadder(last.ladder)}</b>
                              {" · "}
                            </>
                          ) : null}
                          {stats.average != null && stats.pb != null ? (
                            <>
                              Min <b>{stats.average}</b>
                              {" · "}
                              PB <b className="pb">{stats.pb}</b>
                            </>
                          ) : (
                            <>
                              <b>{last.reps}</b> reps · <b>{last.minutes}</b> min
                            </>
                          )}
                        </>
                      ) : (
                        <>No records yet · {defaultMinutes} min</>
                      )}
                    </span>
                  </span>
                  {spark.length > 0 ? (
                    <span className="spark" aria-hidden="true">
                      {spark.map((entry) => (
                        <i
                          key={entry.id}
                          className={stats.pb != null && entry.reps === stats.pb ? "best" : undefined}
                          style={{ height: `${Math.max(18, (entry.reps / maxReps) * 100)}%` }}
                        />
                      ))}
                    </span>
                  ) : (
                    <span className="spark empty" aria-hidden="true" />
                  )}
                  <span className="chev" aria-hidden="true">
                    ›
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </>
  )
}

function AddExerciseDialog({
  defaultColor,
  onClose,
  onSave,
}: {
  defaultColor: string
  onClose: () => void
  onSave: (exercise: Exercise) => void
}) {
  const [name, setName] = useState("")
  const [color, setColor] = useState(defaultColor)
  const [days, setDays] = useState<Weekday[]>([])
  const [pickingColor, setPickingColor] = useState(false)
  const popup = usePopupExit(onClose)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      event.stopImmediatePropagation()
      popup.finish()
    }
    document.addEventListener("keydown", onKey, true)
    return () => document.removeEventListener("keydown", onKey, true)
  }, [popup.finish])

  function toggleDay(day: Weekday) {
    setDays((current) => (current.includes(day) ? current.filter((item) => item !== day) : [...current, day].sort()))
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || days.length === 0) return
    onSave({ id: newId(), name: trimmed, color, days })
  }

  return (
    <div className={popup.leaving ? "picker leaving" : "picker"} onMouseDown={popup.finish}>
      <form
        className={popup.leaving ? "picker-card form-card leaving" : "picker-card form-card"}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-exercise-title"
        onSubmit={submit}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id="add-exercise-title">Add exercise</h2>
        <p className="lead">Color line like My List todos. Pick one or more weekdays.</p>

        <label className="field">
          <span>Name</span>
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Pull-ups" autoFocus />
        </label>

        <div className="field">
          <span>Color</span>
          <button type="button" className="swatch-btn" style={{ background: color }} onClick={() => setPickingColor(true)}>
            Pick color
          </button>
        </div>

        <div className="field">
          <span>Weekdays</span>
          <div className="day-toggles">
            {WEEKDAY_LABELS.map((label, index) => {
              const day = index as Weekday
              const on = days.includes(day)
              return (
                <button key={`${label}-${index}`} type="button" className={on ? "day on" : "day"} onClick={() => toggleDay(day)}>
                  {label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="picker-actions">
          <span />
          <div className="picker-actions-right">
            <button type="button" className="menu-btn" onClick={popup.finish}>
              Cancel
            </button>
            <button type="submit" className="save-btn" disabled={!name.trim() || days.length === 0}>
              Save
            </button>
          </div>
        </div>
      </form>

      {pickingColor && (
        <ColorDialog label="Exercise color" value={color} onSave={setColor} onClose={() => setPickingColor(false)} />
      )}
    </div>
  )
}

function DriveConnectChoice({
  onCancel,
  onFresh,
  onUseLocal,
}: {
  onCancel: () => void
  onFresh: () => void
  onUseLocal: () => void
}) {
  const popup = usePopupExit(onCancel)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      event.stopImmediatePropagation()
      popup.finish()
    }
    document.addEventListener("keydown", onKey, true)
    return () => document.removeEventListener("keydown", onKey, true)
  }, [popup.finish])

  return (
    <div className={popup.leaving ? "picker leaving" : "picker"} onMouseDown={popup.finish}>
      <div
        className={popup.leaving ? "picker-card leaving" : "picker-card"}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drive-connect-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id="drive-connect-title">Connect Google Drive</h2>
        <p className="delete-detail">
          This browser already has data. Start a clean Drive file, or upload what’s here.
        </p>
        <div className="drive-connect-actions">
          <button type="button" className="menu-btn" onClick={popup.finish}>
            Cancel
          </button>
          <button type="button" className="menu-btn" onClick={onFresh}>
            Start fresh
          </button>
          <button type="button" className="save-btn" onClick={onUseLocal} autoFocus>
            Use this browser
          </button>
        </div>
      </div>
    </div>
  )
}
