import type { DoseLog, Medication } from '../types'
import { dayInfo, parseDate, todayStr } from './schedule'

export type TodayDose = {
  medication: Medication
  scheduledAt: number
  status: 'TAKEN' | 'SKIPPED' | 'SNOOZED' | 'MISSED' | 'NEXT' | 'LATER'
}

export function todaySchedule(medications: Medication[], logs: DoseLog[], now = new Date()): TodayDose[] {
  const date = todayStr(now)
  const day = parseDate(date)
  const start = day.getTime()
  const end = start + 86_400_000
  const todayLogs = new Map(logs.filter((log) => log.scheduledAt >= start && log.scheduledAt < end).map((log) => [`${log.medId}:${log.scheduledAt}`, log.status]))
  const doses: TodayDose[] = []
  for (const medication of medications) {
    if (dayInfo(medication, now).status !== 'active') continue
    for (const time of medication.times) {
      const [hours, minutes] = time.split(':').map(Number)
      const scheduledAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes).getTime()
      doses.push({ medication, scheduledAt, status: todayLogs.get(`${medication.id}:${scheduledAt}`) ?? (scheduledAt >= now.getTime() ? 'NEXT' : 'LATER') })
    }
  }
  doses.sort((a, b) => a.scheduledAt - b.scheduledAt || a.medication.name.localeCompare(b.medication.name))
  const nextIndex = doses.findIndex((dose) => dose.status === 'NEXT')
  return doses.map((dose, index) => dose.status === 'NEXT' && index !== nextIndex ? { ...dose, status: 'LATER' } : dose)
}
