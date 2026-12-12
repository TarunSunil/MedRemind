export type Medication = {
  id: string
  name: string
  say?: string
  times: string[]
  startDate: string
  durationDays: number
  createdAt: number
}

export type DoseStatus = 'TAKEN' | 'SKIPPED' | 'SNOOZED' | 'MISSED'

export type DoseLog = {
  id: string
  medId: string
  medName: string
  scheduledAt: number
  status: DoseStatus
  loggedAt: number
}

export type Theme = 'system' | 'light' | 'dark'
export type Tab = 'medications' | 'history' | 'settings'

export type OneOff = {
  at: number
  ids: string[]
  attempt: number
}

export type Ringing = {
  ids: string[]
  names: string
  at: number
  attempt: number
  startedAt: number
}

export type AppState = {
  ready: boolean
  meds: Medication[]
  logs: DoseLog[]
  theme: Theme
  tab: Tab
  oneOff: OneOff | null
  ringing: Ringing | null
}
