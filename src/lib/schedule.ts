import type { Medication } from '../types'

export const parseDate = (date: string) => {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export const todayStr = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

export function endDate(medication: Medication): Date {
  const date = parseDate(medication.startDate)
  date.setDate(date.getDate() + medication.durationDays - 1)
  return date
}

export function dayInfo(medication: Medication, now = new Date()) {
  const day =
    Math.round(
      (parseDate(todayStr(now)).getTime() - parseDate(medication.startDate).getTime()) /
        86_400_000,
    ) + 1

  return {
    day,
    status:
      day < 1 ? ('upcoming' as const) : day > medication.durationDays ? ('completed' as const) : ('active' as const),
  }
}

/** Returns the next scheduled minute strictly after `after`, merging simultaneous medicines. */
export function nextDose(
  medications: Medication[],
  after: number,
): { at: number; meds: Medication[] } | null {
  const candidates: Array<[number, Medication]> = []
  const afterDate = new Date(after)
  const today = new Date(afterDate.getFullYear(), afterDate.getMonth(), afterDate.getDate())

  for (const medication of medications) {
    const courseEnd = endDate(medication).getTime()
    const firstDay = parseDate(medication.startDate)
    const day = new Date(Math.max(firstDay.getTime(), today.getTime()))

    while (day.getTime() <= courseEnd) {
      const hit = medication.times
        .map((time) => {
          const [hours, minutes] = time.split(':').map(Number)
          return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes).getTime()
        })
        .filter((scheduledAt) => scheduledAt > after)
        .sort((left, right) => left - right)[0]

      if (hit !== undefined) {
        candidates.push([hit, medication])
        break
      }

      day.setDate(day.getDate() + 1)
    }
  }

  if (candidates.length === 0) return null
  const at = Math.min(...candidates.map(([scheduledAt]) => scheduledAt))

  return {
    at,
    meds: candidates.filter(([scheduledAt]) => scheduledAt === at).map(([, medication]) => medication),
  }
}
