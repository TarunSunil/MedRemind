import { openDB, type DBSchema } from 'idb'
import type { DoseLog, Medication, Theme } from './types'

interface MedReminderSchema extends DBSchema {
  meds: {
    key: string
    value: Medication
  }
  logs: {
    key: string
    value: DoseLog
    indexes: { 'by-time': number }
  }
  kv: {
    key: string
    value: unknown
  }
}

let database: ReturnType<typeof openDB<MedReminderSchema>> | undefined

function getDatabase() {
  if (!database) {
    database = openDB<MedReminderSchema>('medreminder', 1, {
      upgrade(db) {
        db.createObjectStore('meds', { keyPath: 'id' })
        db.createObjectStore('logs', { keyPath: 'id' }).createIndex('by-time', 'scheduledAt')
        db.createObjectStore('kv')
      },
    })
  }
  return database
}

export const getMeds = async () => (await getDatabase()).getAll('meds')
export const putMed = async (medication: Medication) => (await getDatabase()).put('meds', medication)
export const delMed = async (id: string) => (await getDatabase()).delete('meds', id)
export const addLog = async (log: DoseLog) => (await getDatabase()).put('logs', log)
export const delLog = async (id: string) => (await getDatabase()).delete('logs', id)
export const getLogs = async () =>
  (await (await getDatabase()).getAllFromIndex('logs', 'by-time')).reverse()
export const getKv = async <T,>(key: string) => (await (await getDatabase()).get('kv', key)) as T | undefined
export const setKv = async (key: string, value: unknown) =>
  (await getDatabase()).put('kv', value, key)

export type BackupData = {
  v: 1
  meds: Medication[]
  logs: DoseLog[]
  theme: Theme
}

function isValidTime(value: string) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value)
  return match !== null
}

function isValidDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const [, yearText, monthText, dayText] = match
  const year = Number(yearText)
  const month = Number(monthText)
  const day = Number(dayText)
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

function isMedication(value: unknown): value is Medication {
  if (!value || typeof value !== 'object') return false
  const medication = value as Partial<Medication>
  return (
    typeof medication.id === 'string' &&
    typeof medication.name === 'string' &&
    medication.name.trim().length > 0 &&
    medication.name.length <= 80 &&
    (medication.say === undefined ||
      (typeof medication.say === 'string' && medication.say.length <= 120)) &&
    Array.isArray(medication.times) &&
    medication.times.length > 0 &&
    medication.times.length <= 6 &&
    medication.times.every((time) => typeof time === 'string' && isValidTime(time)) &&
    new Set(medication.times).size === medication.times.length &&
    medication.times.join(',') === [...medication.times].sort().join(',') &&
    typeof medication.startDate === 'string' &&
    isValidDate(medication.startDate) &&
    Number.isInteger(medication.durationDays) &&
    (medication.durationDays ?? 0) > 0 &&
    (medication.durationDays ?? 0) <= 365 &&
    typeof medication.createdAt === 'number' &&
    Number.isFinite(medication.createdAt)
  )
}

function isDoseLog(value: unknown): value is DoseLog {
  if (!value || typeof value !== 'object') return false
  const log = value as Partial<DoseLog>
  return (
    typeof log.id === 'string' &&
    typeof log.medId === 'string' &&
    typeof log.medName === 'string' &&
    typeof log.scheduledAt === 'number' &&
    Number.isFinite(log.scheduledAt) &&
    typeof log.loggedAt === 'number' &&
    Number.isFinite(log.loggedAt) &&
    ['TAKEN', 'SKIPPED', 'SNOOZED', 'MISSED'].includes(log.status ?? '')
  )
}

export function validateBackup(value: unknown): BackupData {
  if (!value || typeof value !== 'object') throw new Error('That file is not a MedReminder backup.')
  const backup = value as Partial<BackupData>
  if (
    backup.v !== 1 ||
    !Array.isArray(backup.meds) ||
    !backup.meds.every(isMedication) ||
    !Array.isArray(backup.logs) ||
    !backup.logs.every(isDoseLog) ||
    !['system', 'light', 'dark'].includes(backup.theme ?? '')
  ) {
    throw new Error('The backup file is incomplete or has an unsupported format.')
  }
  return backup as BackupData
}

export async function exportAll(): Promise<BackupData> {
  const db = await getDatabase()
  const tx = db.transaction(['meds', 'logs', 'kv'], 'readonly')
  const [meds, logs, theme] = await Promise.all([
    tx.objectStore('meds').getAll(),
    tx.objectStore('logs').getAll(),
    tx.objectStore('kv').get('theme'),
  ])
  await tx.done
  return {
    v: 1,
    meds,
    logs,
    theme: theme === 'light' || theme === 'dark' ? theme : 'system',
  }
}

export async function importAll(input: unknown): Promise<BackupData> {
  const backup = validateBackup(input)
  const db = await getDatabase()
  const tx = db.transaction(['meds', 'logs', 'kv'], 'readwrite')
  await Promise.all([
    tx.objectStore('meds').clear(),
    tx.objectStore('logs').clear(),
    tx.objectStore('kv').clear(),
    tx.objectStore('kv').put(backup.theme, 'theme'),
  ])
  for (const medication of backup.meds) await tx.objectStore('meds').put(medication)
  for (const log of backup.logs) await tx.objectStore('logs').put(log)
  await tx.done
  return backup
}
