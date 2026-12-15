import { memo, useCallback, useRef, useState, type FormEvent } from 'react'
import { PlainButton } from './Controls'
import { prepareForMedicationAdd, previewMedication, removeMedicationFromAlarms, rescheduleAlarmCheck } from '../engine'
import { assignTimes, to12h } from '../lib/times'
import { dayInfo, todayStr } from '../lib/schedule'
import { addMedication, deleteMedication, selectMeds, updateMedicationSay, useStoreSelector } from '../store'
import type { Medication } from '../types'
function TimeChip({
  value,
  index,
  onChange,
}: {
  value: string
  index: number
  onChange: (value: string) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)

  function openPicker() {
    const input = inputRef.current
    if (!input) return
    if (input.showPicker) input.showPicker()
    else input.click()
  }

  return (
    <span className="time-chip-wrap">
      <PlainButton className="time-chip" type="button" onClick={openPicker} aria-label={`Change reminder time ${index + 1}, ${to12h(value)}`}>
        {to12h(value)}
      </PlainButton>
      <input
        className="visually-hidden-time"
        ref={inputRef}
        type="time"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={`Reminder time ${index + 1}`}
        tabIndex={-1}
      />
    </span>
  )
}

function AddMedicationForm({
  wakeTime,
  sleepTime,
}: {
  wakeTime: string
  sleepTime: string
}) {
  const nameInput = useRef<HTMLInputElement>(null)
  const [say, setSay] = useState('')
  const [doseCount, setDoseCount] = useState(3)
  const [times, setTimes] = useState(() => assignTimes(3))
  const [durationDays, setDurationDays] = useState(5)
  const [error, setError] = useState('')
  const [added, setAdded] = useState('')
  const [sayMessage, setSayMessage] = useState('')
  const [saving, setSaving] = useState(false)

  function changeCount(count: number) {
    setDoseCount(count)
    setTimes(assignTimes(count, wakeTime, sleepTime))
    setError('')
  }

  function changeTime(index: number, value: string) {
    setTimes((current) => current.map((time, position) => (position === index ? value : time)).sort())
  }

  async function hearName() {
    const name = nameInput.current?.value ?? ''
    if (!name.trim()) {
      setSayMessage('Enter a medication name to hear it.')
      return
    }
    setSayMessage('Playing pronunciation preview…')
    try {
      await previewMedication(name, say)
      setSayMessage('Preview finished.')
    } catch (reason) {
      setSayMessage(reason instanceof Error ? reason.message : 'Could not play this pronunciation.')
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleanName = nameInput.current?.value.trim() ?? ''
    if (!cleanName) {
      setError('Enter a medication name.')
      return
    }
    if (times.some((time) => !/^\d{2}:\d{2}$/.test(time))) {
      setError('Choose a time for every reminder.')
      return
    }
    if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 365) {
      setError('Duration must be between 1 and 365 days.')
      return
    }

    setSaving(true)
    try {
      await prepareForMedicationAdd()
      await addMedication({
        name: cleanName,
        say: say.trim() || undefined,
        times,
        startDate: todayStr(),
        durationDays,
      })
      rescheduleAlarmCheck()
      setAdded(`${cleanName} added to your reminders.`)
      if (nameInput.current) nameInput.current.value = ''
      setSay('')
      setSayMessage('')
      setDoseCount(3)
      setTimes(assignTimes(3, wakeTime, sleepTime))
      setDurationDays(5)
      setError('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save this medication. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="panel add-panel card" aria-labelledby="add-heading">
      <div className="panel-heading">
        <h2 id="add-heading">Add medication</h2>
      </div>
      <form className="medication-form" onSubmit={(event) => void submit(event)}>
        <label className="field-label" htmlFor="medication-name">Medication name</label>
        <input
          ref={nameInput}
          className="text-input"
          id="medication-name"
          type="text"
          maxLength={80}
          autoComplete="off"
          placeholder="e.g. Cetirizine"
          required
        />

        <label className="field-label" htmlFor="medication-say">How it sounds (optional)</label>
        <div className="say-control">
          <input
            className="text-input"
            id="medication-say"
            type="text"
            maxLength={120}
            autoComplete="off"
            placeholder="e.g. setirizeen"
            value={say}
            onChange={(event) => setSay(event.target.value)}
          />
          <PlainButton
            className="secondary-button hear-button"
            type="button"
            onClick={() => void hearName()}
            disabled={saving}
          >
            Hear it
          </PlainButton>
        </div>
        {sayMessage && <p className="form-message" role="status">{sayMessage}</p>}

        <fieldset className="dose-picker">
          <legend className="field-label">Times per day</legend>
          <div className="dose-options">
            {Array.from({ length: 6 }, (_, index) => index + 1).map((count) => (
              <PlainButton
                className="dose-option"
                key={count}
                type="button"
                aria-pressed={doseCount === count}
                selected={doseCount === count}
                onClick={() => changeCount(count)}
              >
                {count}
              </PlainButton>
            ))}
          </div>
        </fieldset>

        <fieldset className="time-picker">
          <legend className="field-label">Reminder times <span>(tap to change)</span></legend>
          <div className="time-options">
            {times.map((time, index) => (
              <TimeChip
                key={time}
                value={time}
                index={index}
                onChange={(value) => changeTime(index, value)}
              />
            ))}
          </div>
        </fieldset>

        <label className="field-label" htmlFor="duration-days">Duration (days)</label>
        <input
          className="text-input"
          id="duration-days"
          type="number"
          inputMode="numeric"
          min={1}
          max={365}
          value={durationDays}
          onChange={(event) => setDurationDays(Number(event.target.value))}
          required
        />

        {error && <p className="form-message is-error" role="alert">{error}</p>}
        {added && <p className="form-message" role="status">{added}</p>}
        <PlainButton className="add-button" type="submit" disabled={saving} primary>
          {saving ? 'Saving…' : 'Add medication'}
        </PlainButton>
      </form>
    </section>
  )
}

const MedicationCard = memo(function MedicationCard({
  medication,
  onDelete,
  onUpdateSay,
}: {
  medication: Medication
  onDelete: (id: string) => void
  onUpdateSay: (id: string, say: string) => Promise<void>
}) {
  const [confirming, setConfirming] = useState(false)
  const [editing, setEditing] = useState(false)
  const [say, setSay] = useState(medication.say ?? '')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const info = dayInfo(medication)
  const status =
    info.status === 'upcoming'
      ? 'Starts soon'
      : info.status === 'completed'
        ? 'Completed'
        : `Day ${info.day} of ${medication.durationDays}`

  async function hearName() {
    setMessage('Playing pronunciation preview…')
    try {
      await previewMedication(medication.name, medication.say)
      setMessage('Preview finished.')
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'Could not play this pronunciation.')
    }
  }

  async function savePronunciation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    try {
      await onUpdateSay(medication.id, say)
      setEditing(false)
      setMessage('Pronunciation saved.')
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'Could not save this pronunciation.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <li className="medication-card card">
      <div className="medication-card-content">
        <div className="medication-copy">
          <h3>{medication.name}</h3>
          <p className="medication-times">{medication.times.map(to12h).join(' · ')}</p>
          <p className={`course-status${info.status === 'completed' ? ' is-complete' : ''}`}>{status}</p>
        </div>
        <div className="medication-actions">
          <PlainButton className="text-button" type="button" onClick={() => void hearName()}>Hear it</PlainButton>
          <PlainButton
            className="text-button"
            type="button"
            onClick={() => {
              const nextEditing = !editing
              if (nextEditing) setSay(medication.say ?? '')
              setEditing(nextEditing)
              setMessage('')
            }}
          >
            {editing ? 'Cancel edit' : 'Edit pronunciation'}
          </PlainButton>
          {confirming ? (
            <div className="delete-confirm" aria-label={`Delete ${medication.name}?`}>
              <span>Delete?</span>
              <PlainButton className="text-button" type="button" onClick={() => setConfirming(false)}>Cancel</PlainButton>
              <PlainButton className="danger-text" type="button" onClick={() => onDelete(medication.id)}>Confirm</PlainButton>
            </div>
          ) : (
            <PlainButton className="text-button delete-button" type="button" onClick={() => setConfirming(true)}>
              Delete
            </PlainButton>
          )}
        </div>
        {editing && (
          <form className="pronunciation-editor" onSubmit={(event) => void savePronunciation(event)}>
            <label className="field-label" htmlFor={`say-${medication.id}`}>How it sounds</label>
            <div className="say-control">
              <input
                className="text-input"
                id={`say-${medication.id}`}
                type="text"
                maxLength={120}
                value={say}
                onChange={(event) => setSay(event.target.value)}
                placeholder="Leave blank to use the built-in pronunciation"
              />
              <PlainButton className="secondary-button hear-button" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </PlainButton>
            </div>
          </form>
        )}
        {message && <p className="medication-feedback" role="status">{message}</p>}
      </div>
    </li>
  )
})

const MedicationList = memo(function MedicationList({ medications }: { medications: Medication[] }) {
  const remove = useCallback(async (id: string) => {
    await removeMedicationFromAlarms(id)
    await deleteMedication(id)
    rescheduleAlarmCheck()
  }, [])
  const onDelete = useCallback((id: string) => void remove(id), [remove])

  return (
    <section className="list-panel" aria-labelledby="list-heading">
      <div className="list-heading">
        <h2 id="list-heading">Your medications</h2>
        {medications.length > 0 && <span className="count-label">{medications.length}</span>}
      </div>
      {medications.length === 0 ? (
        <div className="empty-state card">
          <p>No medications yet.</p>
          <span>Add a medication above to create your first reminder.</span>
        </div>
      ) : (
        <ul className="medication-list">
          {medications.map((medication) => (
            <MedicationCard
              key={medication.id}
              medication={medication}
              onDelete={onDelete}
              onUpdateSay={updateMedicationSay}
            />
          ))}
        </ul>
      )}
    </section>
  )
})

export default function MedicationsPage({
  wakeTime,
  sleepTime,
  showAlertsOff,
  onFixAlerts,
}: {
  wakeTime: string
  sleepTime: string
  showAlertsOff: boolean
  onFixAlerts: () => void
}) {
  const medications = useStoreSelector(selectMeds)
  return (
    <div className="medications-layout">
      <div className="medications-entry">
        {showAlertsOff && (
          <PlainButton className="alerts-off-banner" type="button" onClick={onFixAlerts}>
            Alerts are off, tap to fix
          </PlainButton>
        )}
        <AddMedicationForm wakeTime={wakeTime} sleepTime={sleepTime} />
      </div>
      <MedicationList medications={medications} />
    </div>
  )
}

