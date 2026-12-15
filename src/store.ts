import { useCallback, useRef, useSyncExternalStore } from 'react'
import type { AppState, DoseLog, Medication, OneOff, Ringing, Tab, Theme } from './types'
import { addLog, delMed, getKv, getLogs, getMeds, putMed, setKv } from './db'
import { nextDose } from './lib/schedule'

export type CachedNextReminder = { at: number; names: string } | null
const NEXT_REMINDER_CACHE = 'medreminder:nextReminder'

export function readCachedNextReminder(): CachedNextReminder {
  try {
    const raw = localStorage.getItem(NEXT_REMINDER_CACHE)
    if (!raw) return null
    const value: unknown = JSON.parse(raw)
    if (!value || typeof value !== 'object') return null
    const preview = value as { at?: unknown; names?: unknown }
    return typeof preview.at === 'number' && Number.isFinite(preview.at) && typeof preview.names === 'string'
      ? { at: preview.at, names: preview.names }
      : null
  } catch {
    return null
  }
}

function cacheNextReminder(medications: Medication[]) {
  try {
    const due = nextDose(medications, Date.now())
    if (!due) {
      localStorage.removeItem(NEXT_REMINDER_CACHE)
      return
    }
    localStorage.setItem(NEXT_REMINDER_CACHE, JSON.stringify({ at: due.at, names: due.meds.map(medication => medication.name).join(', ') }))
  } catch {
    // IndexedDB remains the source of truth when storage is restricted.
  }
}

const initialState: AppState = {
  ready: false,
  meds: [],
  logs: [],
  theme: 'system',
  tab: 'medications',
  oneOff: null,
  ringing: null,
}

let state = initialState
const listeners = new Set<() => void>()

export const getState = () => state
export const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const selectReady = (value: AppState) => value.ready
export const selectMeds = (value: AppState) => value.meds
export const selectLogs = (value: AppState) => value.logs
export const selectTheme = (value: AppState) => value.theme
export const selectTab = (value: AppState) => value.tab
export const selectRinging = (value: AppState) => value.ringing

export function useStoreSelector<T>(selector: (value: AppState) => T) {
  const selectionRef = useRef<{ initialized: boolean; value: T }>({ initialized: false, value: undefined as T })
  const getSelection = useCallback(() => {
    const selected = selector(state)
    if (selectionRef.current.initialized && Object.is(selectionRef.current.value, selected)) {
      return selectionRef.current.value
    }
    selectionRef.current = { initialized: true, value: selected }
    return selected
  }, [selector])
  return useSyncExternalStore(subscribe, getSelection, getSelection)
}

export function updateState(update: Partial<AppState>) {
  state = { ...state, ...update }
  if (update.meds) cacheNextReminder(update.meds)
  listeners.forEach((listener) => listener())
}

export async function loadStore() {
  const [meds, logs, savedTheme] = await Promise.all([
    getMeds(),
    getLogs(),
    getKv<Theme>('theme'),
  ])
  let fallbackTheme: string | null = null
  try {
    fallbackTheme = typeof localStorage !== 'undefined' ? localStorage.getItem('theme') : null
  } catch {
    fallbackTheme = null
  }
  const theme =
    savedTheme === 'system' || savedTheme === 'light' || savedTheme === 'dark'
      ? savedTheme
      : fallbackTheme === 'light' || fallbackTheme === 'dark'
        ? fallbackTheme
        : 'system'

  updateState({ meds, logs, theme, ready: true })
  setThemeAttribute(theme)
}

function setThemeAttribute(theme: Theme) {
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem('theme', theme)
  } catch {
    // IndexedDB remains the source of truth when storage is restricted.
  }
}

export async function setTheme(theme: Theme) {
  await setKv('theme', theme)
  setThemeAttribute(theme)
  updateState({ theme })
}

export function setTab(tab: Tab) {
  updateState({ tab })
}

export async function addMedication(input: Omit<Medication, 'id' | 'createdAt'>) {
  const medication: Medication = {
    ...input,
    id: crypto.randomUUID(),
    createdAt: Date.now(),
    times: [...input.times].sort(),
  }
  await putMed(medication)
  updateState({ meds: [...state.meds, medication] })
  return medication
}

export async function updateMedicationSay(id: string, say: string) {
  const medication = state.meds.find((item) => item.id === id)
  if (!medication) throw new Error('That medication could not be found.')

  const updated = { ...medication, say: say.trim() || undefined }
  await putMed(updated)
  updateState({
    meds: state.meds.map((item) => (item.id === id ? updated : item)),
  })
}

export async function deleteMedication(id: string) {
  await delMed(id)
  updateState({ meds: state.meds.filter((medication) => medication.id !== id) })
}

export async function recordDose(log: Omit<DoseLog, 'id' | 'loggedAt'>) {
  const doseLog: DoseLog = { ...log, id: crypto.randomUUID(), loggedAt: Date.now() }
  const nextLogs = [doseLog, ...state.logs].sort((a, b) => b.scheduledAt - a.scheduledAt)
  await addLog(doseLog)
  updateState({ logs: nextLogs })
}

export function updateAlarmState(oneOff: OneOff | null, ringing: Ringing | null) {
  updateState({ oneOff, ringing })
}
