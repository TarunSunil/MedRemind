import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { Clock } from '@phosphor-icons/react/dist/csr/Clock'
import { Plus } from '@phosphor-icons/react/dist/csr/Plus'
import { removeMedicationFromAlarms, rescheduleAlarmCheck } from '../engine'
import { to12h } from '../lib/times'
import { dayInfo, nextDose } from '../lib/schedule'
import { todaySchedule } from '../lib/todaySchedule'
import { deleteMedication, selectLogs, selectMeds, useStoreSelector } from '../store'
import type { Medication } from '../types'

const AddMedicineSheet = lazy(() => import('./MedicineSheets').then((module) => ({ default: module.AddMedicineSheet })))
const MedicineSheet = lazy(() => import('./MedicineSheets').then((module) => ({ default: module.MedicineSheet })))

const DoseRow = memo(function DoseRow({ dose }: { dose: ReturnType<typeof todaySchedule>[number] }) {
  const states: Record<typeof dose.status, { label: string; icon: typeof CheckCircle; className: string }> = {
    TAKEN: { label: 'Taken', icon: CheckCircle, className: 'done' },
    SKIPPED: { label: 'Skipped', icon: Clock, className: '' },
    SNOOZED: { label: 'Snoozed', icon: Clock, className: '' },
    MISSED: { label: 'Missed', icon: Clock, className: 'miss' },
    NEXT: { label: 'Up next', icon: Clock, className: 'next' },
    LATER: { label: 'Later', icon: Clock, className: '' },
  }
  const state = states[dose.status]
  const Icon = state.icon
  return <li className="dose-row"><time className="num" dateTime={new Date(dose.scheduledAt).toISOString()}>{new Date(dose.scheduledAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</time><div className="dose-copy"><strong>{dose.medication.name}</strong><span className={`state ${state.className}`}><Icon aria-hidden="true" size={19} weight="light" />{state.label}</span></div></li>
})

function Countdown({ at }: { at: number }) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    const delay = now === null ? 0 : 60_000 - (Date.now() % 60_000)
    const timer = window.setTimeout(() => setNow(Date.now()), delay)
    return () => window.clearTimeout(timer)
  }, [now])
  const minutes = Math.max(0, Math.ceil((at - (now ?? at)) / 60_000))
  const hours = Math.floor(minutes / 60)
  return <p className="muted">in {hours > 0 ? `${hours} hr ` : ''}{minutes % 60} min</p>
}

const MedicineRow = memo(function MedicineRow({ medication, onOpen }: { medication: Medication; onOpen: (medication: Medication) => void }) {
  const info = dayInfo(medication)
  const status = info.status === 'upcoming' ? 'Starts soon' : info.status === 'completed' ? 'Completed' : `Day ${info.day} of ${medication.durationDays}`
  return <li><button className="row med" type="button" onClick={() => onOpen(medication)}><span><strong>{medication.name}</strong><span className="sub num">{medication.times.map(to12h).join(' · ')}</span><span className="sub">{status}</span></span></button></li>
})

export default function MedicationsPage({ wakeTime, sleepTime, showAlertsOff, onFixAlerts }: { wakeTime: string; sleepTime: string; showAlertsOff: boolean; onFixAlerts: () => void }) {
  const medications = useStoreSelector(selectMeds)
  const logs = useStoreSelector(selectLogs)
  const [addOpen, setAddOpen] = useState(false)
  const [selected, setSelected] = useState<Medication | null>(null)
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    const delay = now === null ? 0 : 60_000 - (Date.now() % 60_000)
    const timer = window.setTimeout(() => setNow(Date.now()), delay)
    return () => window.clearTimeout(timer)
  }, [now])
  const schedule = useMemo(() => now === null ? [] : todaySchedule(medications, logs, new Date(now)), [medications, logs, now])
  const next = useMemo(() => now === null ? null : nextDose(medications, now), [medications, now])
  const onOpenMedication = useCallback((medication: Medication) => setSelected(medication), [])
  const onDelete = useCallback(async (id: string) => { await removeMedicationFromAlarms(id); await deleteMedication(id); rescheduleAlarmCheck() }, [])
  const currentDoseNames = next?.meds.map((medication) => medication.name) ?? []
  const fullDoseNames = currentDoseNames.join(', ')
  const currentDose = currentDoseNames.length > 1
    ? `${currentDoseNames[0]} and ${currentDoseNames.length - 1} more`
    : currentDoseNames.join(' and ')
  return <div className="wrap">
    {showAlertsOff && <button className="alerts-off-banner" type="button" onClick={onFixAlerts}>Alerts are off. Review setup</button>}
    <section className="hero-shell rise" aria-labelledby="next-reminder"><div className="hero-core"><p className="muted" id="next-reminder">Next reminder</p>{next ? <><p className="display num" aria-label={new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(next.at))}><span>{new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', hourCycle: 'h12' }).formatToParts(new Date(next.at)).filter((part) => part.type === 'hour' || part.type === 'minute').map((part) => part.value).join(':')}</span><small>{new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', hourCycle: 'h12' }).formatToParts(new Date(next.at)).find((part) => part.type === 'dayPeriod')?.value}</small></p><p className="hero-meds" aria-label={fullDoseNames}>{currentDose}</p><Countdown at={next.at} /></> : <><p className="hero-meds">No reminders scheduled</p><p className="muted">Add a medicine to create your first reminder.</p></>}<button className="btn" type="button" onClick={() => setAddOpen(true)}>Add a medicine<span className="ico"><Plus size={24} weight="light" /></span></button></div></section>
    <section className="sec" aria-labelledby="today-heading"><h2 id="today-heading">Today</h2>{schedule.length ? <ul className="rows">{schedule.map((dose) => <DoseRow key={`${dose.medication.id}-${dose.scheduledAt}`} dose={dose} />)}</ul> : <p className="empty-state">No medicine reminders today.</p>}</section>
    <section className="sec" aria-labelledby="list-heading"><h2 id="list-heading">Your medicines</h2>{medications.length ? <ul className="rows">{medications.map((medication) => <MedicineRow key={medication.id} medication={medication} onOpen={onOpenMedication} />)}</ul> : <p className="empty-state">Your medicines will appear here.</p>}</section>
    {addOpen && <Suspense fallback={null}><AddMedicineSheet wakeTime={wakeTime} sleepTime={sleepTime} onClose={() => setAddOpen(false)} /></Suspense>}
    {selected && <Suspense fallback={null}><MedicineSheet key={selected.id} medication={selected} onClose={() => setSelected(null)} onDelete={onDelete} /></Suspense>}
  </div>
}
