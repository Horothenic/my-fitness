import { addDays, isoDate, newId, previousMonthPrefix, type Entry, type Exercise } from "./model"

/** Seed data so the local build is clickable on day one. */
export function sampleExercises(): Exercise[] {
  return [
    { id: newId(), name: "Pull-ups", color: "#4493F8", days: [2] },
    { id: newId(), name: "Push-ups", color: "#57AB5A", days: [0] },
    { id: newId(), name: "Dips", color: "#E3B341", days: [1] },
    { id: newId(), name: "Squats", color: "#F47067", days: [3] },
    { id: newId(), name: "Hanging knee raises", color: "#BC8CFF", days: [4] },
    { id: newId(), name: "Inverted rows", color: "#39D0D0", days: [2, 5] },
  ]
}

export function sampleEntries(exercises: Exercise[], today = new Date()): Entry[] {
  const todayIso = isoDate(today)
  const lastMonth = previousMonthPrefix(today)
  const pull = exercises.find((exercise) => exercise.name === "Pull-ups")
  const push = exercises.find((exercise) => exercise.name === "Push-ups")
  const dips = exercises.find((exercise) => exercise.name === "Dips")
  if (!pull || !push || !dips) return []

  const lastMonthDays = [3, 7, 10, 14, 17, 21, 24, 28]
  const pullLadders = [3, 3, 4, 4, 4, 5, 5, 5] as const
  const pullHistory: Entry[] = lastMonthDays.map((day, index) => ({
    id: newId(),
    exerciseId: pull.id,
    date: `${lastMonth}-${String(day).padStart(2, "0")}`,
    reps: [58, 64, 70, 68, 74, 77, 86, 82][index],
    minutes: 45,
    ladder: pullLadders[index],
  }))

  return [
    ...pullHistory,
    {
      id: newId(),
      exerciseId: push.id,
      date: addDays(todayIso, -2),
      reps: 198,
      minutes: 45,
      ladder: 5,
    },
    {
      id: newId(),
      exerciseId: dips.id,
      date: addDays(todayIso, -1),
      reps: 110,
      minutes: 44,
      ladder: 2,
    },
  ]
}
