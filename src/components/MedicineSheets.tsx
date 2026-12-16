import { memo, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { SpeakerHigh } from '@phosphor-icons/react/dist/csr/SpeakerHigh'
import { X } from '@phosphor-icons/react/dist/csr/X'
import { Plus } from '@phosphor-icons/react/dist/csr/Plus'
import { Minus } from '@phosphor-icons/react/dist/csr/Minus'
import { prepareForMedicationAdd, previewMedication, rescheduleAlarmCheck } from '../engine'
import { assignTimes, to12h } from '../lib/times'
import { dayInfo, todayStr } from '../lib/schedule'
import { addMedication, updateMedicationSay } from '../store'
import type { Medication } from '../types'

const AddForm = memo(function AddForm({ wakeTime, sleepTime, onClose }: { wakeTime: string; sleepTime: string; onClose: () => void }) {
  const nameRef = useRef<HTMLInputElement>(null)
  const [say, setSay] = useState('')
  const [count, setCount] = useState(3)
  const [times, setTimes] = useState(() => assignTimes(3, wakeTime, sleepTime))
  const [days, setDays] = useState(5)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = nameRef.current?.value.trim() ?? ''
    if (!name || days < 1 || days > 365 || times.some((time) => !time)) return
    if (new Set(times).size !== times.length) { setMessage('Choose a different time for each reminder.'); return }
    setBusy(true)
    try {
      await prepareForMedicationAdd()
      await addMedication({ name, say: say.trim() || undefined, times: [...times].sort(), startDate: todayStr(), durationDays: days })
      rescheduleAlarmCheck()
      onClose()
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save this medicine.') }
    finally { setBusy(false) }
  }
  function setDoseCount(value: number) { setCount(value); setTimes(assignTimes(value, wakeTime, sleepTime)) }
  return <form className="medicine-form" onSubmit={(event) => void submit(event)}>
    <label className="field"><span>Name</span><input className="input" id="medication-name" ref={nameRef} maxLength={80} autoComplete="off" placeholder="e.g. Cetirizine" required /></label>
    <label className="field"><span>How it sounds <small>(optional)</small></span><div className="inline-field"><input className="input" value={say} onChange={(event) => setSay(event.target.value)} maxLength={120} placeholder="Pronunciation guide" /><button className="ghost" type="button" onClick={() => { const name = nameRef.current?.value ?? ''; if (name.trim()) void previewMedication(name, say) }}><SpeakerHigh size={22} weight="light" /> Hear it</button></div></label>
    <fieldset className="field"><legend>Times per day</legend><div className="seg">{[1, 2, 3, 4, 5, 6].map((n) => <button className="opt" key={n} type="button" aria-pressed={count === n} onClick={() => setDoseCount(n)}>{n}</button>)}</div></fieldset>
    <fieldset className="field"><legend>Reminder times</legend><div className="time-fields">{times.map((time, index) => <label className="time-field" key={index}><span>Reminder {index + 1}</span><input className="input num" type="time" value={time} onChange={(event) => setTimes((current) => current.map((old, i) => i === index ? event.target.value : old).sort())} required /></label>)}</div></fieldset>
    <div className="field"><span>For how many days</span><div className="stepper"><button type="button" className="opt" aria-label="Decrease days" onClick={() => setDays((value) => Math.max(1, value - 1))}><Minus size={22} weight="light" /></button><strong className="num">{days} days</strong><button type="button" className="opt" aria-label="Increase days" onClick={() => setDays((value) => Math.min(365, value + 1))}><Plus size={22} weight="light" /></button></div></div>
    {message && <p role="alert" className="form-message">{message}</p>}
    <button className="btn block" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save medicine'}</button>
  </form>
})

function Sheet({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const sheetRef = useRef<HTMLElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose }, [onClose])
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    sheetRef.current?.querySelector<HTMLElement>('#medication-name, button, input')?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); closeRef.current(); return }
      if (event.key !== 'Tab' || !sheetRef.current) return
      const focusable = [...sheetRef.current.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [])
  return createPortal(<><button className="sheet-scrim on" aria-label="Close sheet" onClick={onClose} /><section ref={sheetRef} className="sheet on" role="dialog" aria-modal="true" aria-label={title}><div className="grab" /><div className="sheet-head"><h2>{title}</h2><button type="button" className="sheet-close" aria-label="Close" onClick={onClose}><X size={24} weight="light" /></button></div>{children}</section></>, document.body)
}

export function AddMedicineSheet({ wakeTime, sleepTime, onClose }: { wakeTime: string; sleepTime: string; onClose: () => void }) {
  return <Sheet title="Add a medicine" onClose={onClose}><AddForm wakeTime={wakeTime} sleepTime={sleepTime} onClose={onClose} /></Sheet>
}

export function MedicineSheet({ medication, onClose, onDelete }: { medication: Medication; onClose: () => void; onDelete: (id: string) => Promise<void> }) {
  const [say, setSay] = useState(medication.say ?? '')
  const [editing, setEditing] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [message, setMessage] = useState('')
  const info = dayInfo(medication)
  const progress = info.status === 'upcoming' ? 'Starts soon' : info.status === 'completed' ? 'Completed' : `Day ${info.day} of ${medication.durationDays}`
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try { await updateMedicationSay(medication.id, say); setEditing(false); setMessage('Pronunciation saved.') }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save pronunciation.') }
  }
  return <Sheet title={medication.name} onClose={onClose}>
    <p className="muted num">{medication.times.map(to12h).join(' · ')} · {progress}</p>
    <div className="actions"><button className="ghost" type="button" onClick={() => void previewMedication(medication.name, medication.say)}><SpeakerHigh size={22} weight="light" /> Hear it</button><button className="ghost" type="button" onClick={() => { setEditing((value) => !value); setSay(medication.say ?? '') }}>Edit pronunciation</button></div>
    {editing && <form onSubmit={(event) => void save(event)} className="field"><label htmlFor="pronunciation">How it sounds</label><input className="input" id="pronunciation" value={say} onChange={(event) => setSay(event.target.value)} maxLength={120} /><button className="btn block" type="submit">Save pronunciation</button></form>}
    {message && <p role="status">{message}</p>}
    {confirm ? <div className="actions"><button className="ghost danger" type="button" onClick={() => void onDelete(medication.id).then(onClose)}>Delete medicine</button><button className="ghost" type="button" onClick={() => setConfirm(false)}>Keep it</button></div> : <button className="ghost danger" type="button" onClick={() => setConfirm(true)}>Delete</button>}
  </Sheet>
}
