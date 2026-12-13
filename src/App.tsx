import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type FormEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { exportAll, getKv, importAll, setKv } from './db'
import { Glass, GlassButton, GlassSwitch } from './components/Glass'
import {
  initializeAlarmEngine,
  prepareForMedicationAdd,
  previewMedication,
  previewSpeech,
  resetAlarmEngineAfterImport,
  removeMedicationFromAlarms,
  setKeepScreenOn,
  skipDose,
  snoozeDose,
  stopAlarmEngine,
  takeDose,
  testCall,
  unlockAlerts,
} from './engine'
import { assignTimes, to12h } from './lib/times'
import { dayInfo, todayStr } from './lib/schedule'
import { drugs } from './lib/drugs'
import {
  DEFAULT_DISPLAY_SETTINGS,
  loadDisplaySettings,
  saveDisplaySetting,
  type DisplaySettingKey,
  type DisplaySettings,
  type TextSize,
} from './lib/displaySettings'
import { shouldShowSetup, type SetupNotificationState } from './lib/setup'
import { availableVoices, getVoiceSource } from './lib/voice'
import {
  addMedication,
  deleteMedication,
  getState,
  loadStore,
  setTab,
  setTheme,
  subscribe,
  updateMedicationSay,
} from './store'
import type { DoseLog, Medication, Tab, Theme } from './types'

function useAppState() {
  return useSyncExternalStore(subscribe, getState, getState)
}

function BellIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M12 32.5c2.8-3 4-6.5 4-12.1 0-5.3 3.2-9.2 8-9.2s8 3.9 8 9.2c0 5.6 1.2 9.1 4 12.1H12Z"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M20.5 37c.7 1.5 1.9 2.3 3.5 2.3s2.8-.8 3.5-2.3" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  )
}

function Header({
  active,
  onChange,
  navigationVisible,
  theme,
  onThemeChange,
}: {
  active: Tab
  onChange: (tab: Tab) => void
  navigationVisible: boolean
  theme: Theme
  onThemeChange: (theme: Theme) => void
}) {
  return (
    <header className="app-header">
      <h1>Medication reminders</h1>
      <div className="header-controls">
        {navigationVisible && <Navigation active={active} onChange={onChange} />}
        <label className="theme-picker">
          <span>Theme</span>
          <select value={theme} onChange={(event) => onThemeChange(event.target.value as Theme)}>
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
      </div>
    </header>
  )
}

function Navigation({ active, onChange }: { active: Tab; onChange: (tab: Tab) => void }) {
  const navRef = useRef<HTMLElement | null>(null)
  const [indicator, setIndicator] = useState({ left: 0, width: 0 })
  const [desktopLayout, setDesktopLayout] = useState(() =>
    window.matchMedia('(min-width: 60rem)').matches,
  )
  useEffect(() => {
    const media = window.matchMedia('(min-width: 60rem)')
    const updateLayout = () => setDesktopLayout(media.matches)
    media.addEventListener('change', updateLayout)
    return () => media.removeEventListener('change', updateLayout)
  }, [])
  useLayoutEffect(() => {
    const nav = navRef.current
    if (!nav) return
    let frame = 0
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const selected = nav.querySelector<HTMLElement>('[aria-current="page"]')
        if (!selected) return
        const navBounds = nav.getBoundingClientRect()
        const selectedBounds = selected.getBoundingClientRect()
        setIndicator({
          left: selectedBounds.left - navBounds.left,
          width: selectedBounds.width,
        })
      })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(nav)
    window.addEventListener('resize', measure, { passive: true })
    const textObserver = new MutationObserver(measure)
    textObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-text'],
    })
    measure()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      textObserver.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [active])
  const tabs: Array<{ id: Tab; label: string; icon: string }> = [
    { id: 'medications', label: 'Medications', icon: 'M12 3v18M3 12h18' },
    { id: 'history', label: 'History', icon: 'M3 12a9 9 0 1 0 2.64-6.36M3 4v5h5m4-1v5l3 2' },
    { id: 'settings', label: 'Settings', icon: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm0-6v2m0 15v2m9-9h-2M5 12H3m15.36-6.36-1.42 1.42M7.06 16.94l-1.42 1.42m12.72 0-1.42-1.42M7.06 7.06 5.64 5.64' },
  ]
  const navigation = (
    <Glass className="primary-nav" tone="bar" width="var(--nav-width)" height="auto">
      <nav ref={navRef} className="primary-nav-content" aria-label="Main navigation">
        <span
          className="nav-indicator"
          aria-hidden="true"
          style={{
            width: indicator.width,
            transform: `translateX(${indicator.left}px)`,
          }}
        />
        {tabs.map((tab) => (
          <button
            className={`nav-tab springy${active === tab.id ? ' is-active' : ''}`}
            key={tab.id}
            type="button"
            aria-current={active === tab.id ? 'page' : undefined}
            onClick={() => onChange(tab.id)}
          >
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d={tab.icon} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="nav-tab-label">
              <span className="nav-label-long">{tab.label}</span>
              <span className="nav-label-short">{tab.id === 'medications' ? 'Meds' : tab.label}</span>
            </span>
            <span className="nav-check" aria-hidden="true">{active === tab.id ? '✓' : ''}</span>
          </button>
        ))}
      </nav>
    </Glass>
  )
  return desktopLayout
    ? navigation
    : createPortal(
        <>
          <div className="scroll-edge" aria-hidden="true" />
          {navigation}
        </>,
        document.body,
      )
}

function currentNotificationPermission(): NotificationPermission | 'unsupported' {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
}

function wasSetupDismissedThisSession() {
  try {
    return window.sessionStorage.getItem('setupLater') === 'true'
  } catch {
    return false
  }
}

function SetupDialog({
  open,
  setupDone,
  permission,
  soundTested,
  continueWithoutNotifications,
  onRequestPermission,
  onTestSound,
  onContinueWithoutNotifications,
  onComplete,
  onLater,
}: {
  open: boolean
  setupDone: boolean
  permission: NotificationPermission | 'unsupported'
  soundTested: boolean
  continueWithoutNotifications: boolean
  onRequestPermission: () => Promise<NotificationPermission | 'unsupported'>
  onTestSound: () => Promise<void>
  onContinueWithoutNotifications: () => Promise<void>
  onComplete: () => void
  onLater: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const firstActionRef = useRef<HTMLButtonElement>(null)
  const [keepOn, setKeepOn] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    void getKv<boolean>('keepScreenOn').then((enabled) => {
      if (active) setKeepOn(enabled ?? false)
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!open || !dialog) return
    if (!dialog.open) dialog.showModal()
    firstActionRef.current?.focus({ preventScroll: true })
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [open])

  useEffect(() => {
    const notificationState: SetupNotificationState = continueWithoutNotifications
      ? 'continued'
      : permission
    if (!open || setupDone || shouldShowSetup({ setupDone: false, notif: notificationState, soundTested })) return
    const timeout = window.setTimeout(onComplete, 1_500)
    return () => window.clearTimeout(timeout)
  }, [continueWithoutNotifications, onComplete, open, permission, setupDone, soundTested])

  const notificationState: SetupNotificationState = continueWithoutNotifications
    ? 'continued'
    : permission
  const allSet =
    open &&
    !setupDone &&
    !shouldShowSetup({ setupDone: false, notif: notificationState, soundTested })

  async function enableNotifications() {
    setBusy(true)
    try {
      const result = await onRequestPermission()
      setMessage(result === 'granted' ? 'Notifications are enabled.' : '')
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'Could not request notification permission.')
    } finally {
      setBusy(false)
    }
  }

  async function runSoundTest() {
    setBusy(true)
    try {
      await onTestSound()
      setMessage('Test call scheduled. Keep MedReminder open for the alert in 10 seconds.')
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'Could not schedule a test call.')
    } finally {
      setBusy(false)
    }
  }

  async function chooseContinueWithoutNotifications() {
    setBusy(true)
    try {
      await onContinueWithoutNotifications()
      setMessage('Continuing without notifications. Complete the sound test to finish setup.')
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'Could not save this setup choice.')
    } finally {
      setBusy(false)
    }
  }

  async function toggleKeepOn(checked: boolean) {
    try {
      await setKeepScreenOn(checked)
      setKeepOn(checked)
      setMessage(checked ? 'The screen will stay awake while the app is open.' : '')
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'Could not change the screen setting.')
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="gdialog"
      aria-labelledby="setup-heading"
      onCancel={(event) => {
        event.preventDefault()
        onLater()
      }}
    >
      <Glass className="setup-dialog-glass" tone="sheet" width="100%" height="auto" radius={40} edge={0.05} bend={-110}>
        <div className="setup-dialog-content">
          <div className="panel-heading">
            <h2 id="setup-heading">One-time setup</h2>
            <p>Set up alerts and sound for your medication reminders.</p>
          </div>
          <ol className="setup-actions">
            {permission !== 'unsupported' && (
              <li className="setup-step">
                <span className={`setup-number${permission === 'granted' || continueWithoutNotifications ? ' is-done' : ''}`} aria-hidden="true">
                  {permission === 'granted' || continueWithoutNotifications ? '✓' : '1'}
                </span>
                <div className="setup-step-content">
                  <h3>Allow notifications</h3>
                  {permission === 'granted' ? (
                    <p>Notifications are enabled.</p>
                  ) : continueWithoutNotifications ? (
                    <p>Continuing without notifications.</p>
                  ) : permission === 'denied' ? (
                    <>
                      <p role="alert">To re-enable notifications: browser Settings → Site settings → Notifications.</p>
                      <GlassButton
                        ref={firstActionRef}
                        className="secondary-button"
                        type="button"
                        disabled={busy}
                        onClick={() => void chooseContinueWithoutNotifications()}
                      >
                        Continue without notifications
                      </GlassButton>
                    </>
                  ) : (
                    <GlassButton
                      ref={firstActionRef}
                      className="secondary-button"
                      type="button"
                      disabled={busy}
                      primary
                      onClick={() => void enableNotifications()}
                    >
                      Allow notifications
                    </GlassButton>
                  )}
                </div>
              </li>
            )}
            <li className="setup-step">
              <span className={`setup-number${soundTested ? ' is-done' : ''}`} aria-hidden="true">
                {soundTested ? '✓' : permission === 'unsupported' ? '1' : '2'}
              </span>
              <div className="setup-step-content">
                <h3>Test sound and voice</h3>
                <p>{soundTested ? 'Sound test completed.' : 'A test call will ring in 10 seconds.'}</p>
                <GlassButton
                  ref={permission === 'unsupported' || permission === 'granted' || continueWithoutNotifications ? firstActionRef : undefined}
                  className="secondary-button"
                  type="button"
                  disabled={busy || allSet}
                  primary
                  onClick={() => void runSoundTest()}
                >
                  {soundTested ? 'Test again' : 'Test sound and voice'}
                </GlassButton>
              </div>
            </li>
            <li className="setup-step setup-switch-step">
              <span className={`setup-number${keepOn ? ' is-done' : ''}`} aria-hidden="true">
                {keepOn ? '✓' : '3'}
              </span>
              <GlassSwitch
                checked={keepOn}
                label="Keep screen on while MedReminder is open"
                description="Recommended while using MedReminder."
                onChange={(checked) => void toggleKeepOn(checked)}
              />
            </li>
          </ol>
          <p className="setup-tip">To install the app, open the Chrome menu and choose Install app.</p>
          {allSet && <p className="inline-message" role="status">All set ✓</p>}
          {message && <p className="inline-message" role="status">{message}</p>}
          <div className="setup-dialog-actions">
            <GlassButton className="text-button" type="button" onClick={onLater}>Later</GlassButton>
          </div>
        </div>
      </Glass>
    </dialog>
  )
}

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
      <GlassButton className="time-chip" type="button" onClick={openPicker} aria-label={`Change reminder time ${index + 1}, ${to12h(value)}`}>
        {to12h(value)}
      </GlassButton>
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
  const [name, setName] = useState('')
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
    const cleanName = name.trim()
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
      setAdded(`${cleanName} added to your reminders.`)
      setName('')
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
          className="text-input"
          id="medication-name"
          type="text"
          maxLength={80}
          autoComplete="off"
          placeholder="e.g. Cetirizine"
          value={name}
          onChange={(event) => setName(event.target.value)}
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
          <GlassButton
            className="secondary-button hear-button"
            type="button"
            onClick={() => void hearName()}
            disabled={!name.trim() || saving}
          >
            Hear it
          </GlassButton>
        </div>
        {sayMessage && <p className="form-message" role="status">{sayMessage}</p>}

        <fieldset className="dose-picker">
          <legend className="field-label">Times per day</legend>
          <div className="dose-options">
            {Array.from({ length: 6 }, (_, index) => index + 1).map((count) => (
              <GlassButton
                className="dose-option"
                key={count}
                type="button"
                aria-pressed={doseCount === count}
                selected={doseCount === count}
                onClick={() => changeCount(count)}
              >
                {count}
              </GlassButton>
            ))}
          </div>
        </fieldset>

        <fieldset className="time-picker">
          <legend className="field-label">Reminder times <span>(tap to change)</span></legend>
          <div className="time-options">
            {times.map((time, index) => (
              <TimeChip
                key={`${index}-${doseCount}`}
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
        <GlassButton className="add-button" type="submit" disabled={saving} primary>
          {saving ? 'Saving…' : 'Add medication'}
        </GlassButton>
      </form>
    </section>
  )
}

function MedicationCard({
  medication,
  index,
  onDelete,
  onUpdateSay,
}: {
  medication: Medication
  index: number
  onDelete: () => void
  onUpdateSay: (say: string) => Promise<void>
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
      await onUpdateSay(say)
      setEditing(false)
      setMessage('Pronunciation saved.')
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'Could not save this pronunciation.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <li className="medication-card card pop-in" style={{ '--i': index } as CSSProperties}>
      <div className="medication-card-content">
        <div className="medication-copy">
          <h3>{medication.name}</h3>
          <p className="medication-times">{medication.times.map(to12h).join(' · ')}</p>
          <p className={`course-status${info.status === 'completed' ? ' is-complete' : ''}`}>{status}</p>
        </div>
        <div className="medication-actions">
          <GlassButton className="text-button" type="button" onClick={() => void hearName()}>Hear it</GlassButton>
          <GlassButton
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
          </GlassButton>
          {confirming ? (
            <div className="delete-confirm" aria-label={`Delete ${medication.name}?`}>
              <span>Delete?</span>
              <GlassButton className="text-button" type="button" onClick={() => setConfirming(false)}>Cancel</GlassButton>
              <GlassButton className="danger-text" type="button" onClick={onDelete}>Confirm</GlassButton>
            </div>
          ) : (
            <GlassButton className="text-button delete-button" type="button" onClick={() => setConfirming(true)}>
              Delete
            </GlassButton>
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
              <GlassButton className="secondary-button hear-button" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </GlassButton>
            </div>
          </form>
        )}
        {message && <p className="medication-feedback" role="status">{message}</p>}
      </div>
    </li>
  )
}

function MedicationList({ medications }: { medications: Medication[] }) {
  async function remove(id: string) {
    await removeMedicationFromAlarms(id)
    await deleteMedication(id)
  }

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
          {medications.map((medication, index) => (
            <MedicationCard
              key={medication.id}
              medication={medication}
              index={index}
              onDelete={() => void remove(medication.id)}
              onUpdateSay={(say) => updateMedicationSay(medication.id, say)}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

function MedicationsPage({
  medications,
  wakeTime,
  sleepTime,
  showAlertsOff,
  onFixAlerts,
}: {
  medications: Medication[]
  wakeTime: string
  sleepTime: string
  showAlertsOff: boolean
  onFixAlerts: () => void
}) {
  return (
    <div className="medications-layout">
      <div className="medications-entry">
        {showAlertsOff && (
          <GlassButton className="alerts-off-banner" type="button" onClick={onFixAlerts}>
            Alerts are off, tap to fix
          </GlassButton>
        )}
        <AddMedicationForm wakeTime={wakeTime} sleepTime={sleepTime} />
      </div>
      <MedicationList medications={medications} />
    </div>
  )
}

function dateLabel(timestamp: number) {
  const date = new Date(timestamp)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  const sameDay = (left: Date, right: Date) =>
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  if (sameDay(date, today)) return 'Today'
  if (sameDay(date, yesterday)) return 'Yesterday'
  return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
}

function statusLabel(status: DoseLog['status']) {
  return {
    TAKEN: 'Taken',
    SKIPPED: 'Skipped',
    SNOOZED: 'Snoozed',
    MISSED: 'Missed',
  }[status]
}

function VoiceTestAction({
  root,
  label,
  accessibleLabel,
  onClick,
  disabled = false,
}: {
  root: HTMLOListElement | null
  label: string
  accessibleLabel: string
  onClick: () => void
  disabled?: boolean
}) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const button = buttonRef.current
    if (!button || !root || !('IntersectionObserver' in window)) {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry?.isIntersecting ?? false),
      { root, rootMargin: '72px 0px' },
    )
    observer.observe(button)
    return () => observer.disconnect()
  }, [root])

  return (
    <GlassButton
      ref={buttonRef}
      className="text-button"
      type="button"
      surface={visible}
      onClick={onClick}
      aria-label={accessibleLabel}
      disabled={disabled}
    >
      {label}
    </GlassButton>
  )
}

function HistoryPage({ logs }: { logs: DoseLog[] }) {
  const groups = useMemo(() => {
    const result = new Map<string, DoseLog[]>()
    logs.forEach((log) => {
      const key = new Date(log.scheduledAt).toDateString()
      result.set(key, [...(result.get(key) ?? []), log])
    })
    return [...result.entries()]
  }, [logs])

  return (
    <section className="history-page" aria-labelledby="history-heading">
      <div className="page-title-row">
        <div>
          <h2 id="history-heading">Dose history</h2>
          <p>Recent reminders and how they were handled.</p>
        </div>
      </div>
      {groups.length === 0 ? (
        <div className="empty-state">
          <p>Your history will appear here.</p>
          <span>When a reminder rings, choose Taken, Snooze, or Skip.</span>
        </div>
      ) : (
        <div className="history-groups">
          {groups.map(([key, dayLogs], index) => (
            <section
              className="history-group card pop-in"
              key={key}
              style={{ '--i': index } as CSSProperties}
              aria-label={dateLabel(dayLogs[0].scheduledAt)}
            >
              <h3>{dateLabel(dayLogs[0].scheduledAt)}</h3>
              <ul>
                {dayLogs.map((log) => (
                  <li className="history-row" key={log.id}>
                    <div className="history-medication">
                      <strong>{log.medName}</strong>
                      <span>{new Date(log.scheduledAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span>
                    </div>
                    <span className={`dose-status status-${log.status.toLowerCase()}`}>
                      {statusLabel(log.status)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </section>
  )
}

function VoiceLab() {
  const [voices, setVoices] = useState(availableVoices)
  const [savedVoice, setSavedVoice] = useState('')
  const [speed, setSpeed] = useState(0.85)
  const [sample, setSample] = useState('Time to take your medication.')
  const [playing, setPlaying] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [testListElement, setTestListElement] = useState<HTMLOListElement | null>(null)

  useEffect(() => {
    let active = true
    let unsubscribe = () => {}
    const source = getVoiceSource()

    if (source) {
      const refreshVoices = () => setVoices(source.getVoices())
      refreshVoices()
      unsubscribe = source.subscribe(refreshVoices)
    }

    void Promise.all([getKv<string>('speechVoice'), getKv<number>('speechRate')])
      .then(([voice, rate]) => {
        if (!active) return
        setSavedVoice(typeof voice === 'string' ? voice : '')
        setSpeed(
          typeof rate === 'number' && Number.isFinite(rate)
            ? Math.min(1.2, Math.max(0.6, rate))
            : 0.85,
        )
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : 'Could not load saved voice settings.')
        }
      })

    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  async function saveVoice(value: string) {
    try {
      await setKv('speechVoice', value || null)
      setSavedVoice(value)
      setError('')
      setMessage(value ? 'Voice preference saved.' : 'Automatic voice selection enabled.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save the selected voice.')
    }
  }

  async function saveSpeed(value: number) {
    try {
      await setKv('speechRate', value)
      setSpeed(value)
      setError('')
      setMessage('Medicine name speed saved.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save the speech speed.')
    }
  }

  async function play(text: string, medicine?: { name: string; say: string }) {
    setPlaying(true)
    setError('')
    setMessage('Playing…')
    try {
      if (medicine) await previewMedication(medicine.name, medicine.say)
      else await previewSpeech(text)
      setMessage('Playback finished.')
    } catch (reason) {
      setMessage('')
      setError(reason instanceof Error ? reason.message : 'Could not play this speech sample.')
    } finally {
      setPlaying(false)
    }
  }

  async function copyEntry(medicine: { name: string; say: string }) {
    const escape = (value: string) => value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
    const entry = `{ name: '${escape(medicine.name)}', say: '${escape(medicine.say)}' }`
    try {
      if (!navigator.clipboard) throw new Error('Clipboard access is unavailable in this browser.')
      await navigator.clipboard.writeText(entry)
      setError('')
      setMessage(`Copied pronunciation entry for ${medicine.name}.`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not copy this pronunciation entry.')
    }
  }

  return (
    <section className="panel settings-section card voice-lab" aria-labelledby="voice-lab-heading">
      <div className="panel-heading">
        <h3 id="voice-lab-heading">Voice lab</h3>
        <p>Choose a browser voice, adjust its pace, and check medicine names.</p>
      </div>

      <div className="voice-settings">
        <label className="setting-field" htmlFor="speech-voice">
          <span>Speech voice</span>
          <select
            id="speech-voice"
            value={savedVoice}
            onChange={(event) => void saveVoice(event.target.value)}
          >
            <option value="">Automatic (recommended)</option>
            {voices.map((voice, index) => (
              <option key={`${voice.voiceURI}-${index}`} value={voice.voiceURI || voice.name}>
                {voice.name} ({voice.lang})
              </option>
            ))}
          </select>
        </label>

        <label className="voice-speed" htmlFor="voice-speed">
          <span className="field-label">Medicine name speed</span>
          <input
            id="voice-speed"
            type="range"
            min="0.6"
            max="1.2"
            step="0.05"
            value={speed}
            onChange={(event) => void saveSpeed(Number(event.target.value))}
          />
          <output htmlFor="voice-speed">{speed.toFixed(2)}×</output>
        </label>
      </div>

      <div className="voice-sample">
        <label className="field-label" htmlFor="voice-sample">Try any text</label>
        <div className="say-control">
          <input
            className="text-input"
            id="voice-sample"
            type="text"
            maxLength={240}
            value={sample}
            onChange={(event) => setSample(event.target.value)}
          />
          <GlassButton
            className="secondary-button hear-button"
            type="button"
            onClick={() => void play(sample)}
            disabled={playing || !sample.trim()}
          >
            Play
          </GlassButton>
        </div>
      </div>

      <div className="voice-test-heading">
        <h4>Medicine pronunciation checks</h4>
        <p>Each respelling is the fallback spoken by the alarm.</p>
      </div>
      <ol className="voice-test-list" ref={setTestListElement}>
        {drugs.slice(0, 25).map((medicine) => (
          <li className="voice-test-row" key={medicine.name}>
            <div className="voice-test-name">
              <strong>{medicine.name}</strong>
              <span>{medicine.say}</span>
            </div>
            <div className="voice-test-actions">
              <VoiceTestAction
                root={testListElement}
                label="Play"
                accessibleLabel={`Play ${medicine.name}`}
                onClick={() => void play('', medicine)}
                disabled={playing}
              />
              <VoiceTestAction
                root={testListElement}
                label="Copy entry"
                accessibleLabel={`Copy entry for ${medicine.name}`}
                onClick={() => void copyEntry(medicine)}
              />
            </div>
          </li>
        ))}
      </ol>
      {message && <p className="voice-message" role="status">{message}</p>}
      {error && <p className="voice-message is-error" role="alert">{error}</p>}
    </section>
  )
}

function DisplaySettingsSection() {
  const [settings, setSettings] = useState<DisplaySettings>(DEFAULT_DISPLAY_SETTINGS)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void loadDisplaySettings(undefined, document.documentElement)
      .then(({ settings: saved, mirrorError }) => {
        if (!active) return
        setSettings(saved)
        if (mirrorError) setError(`Could not read the display preference mirror: ${mirrorError}`)
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : 'Could not load display settings.')
        }
      })
    return () => {
      active = false
    }
  }, [])

  async function update<K extends DisplaySettingKey>(key: K, value: DisplaySettings[K]) {
    try {
      const mirrorError = await saveDisplaySetting(key, value, undefined, document.documentElement)
      setSettings((current) => ({ ...current, [key]: value }))
      setError(mirrorError ?? '')
      setMessage(mirrorError ? '' : 'Display preference saved.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save display settings.')
      setMessage('')
    }
  }

  const textSizes: Array<{ value: TextSize; label: string }> = [
    { value: 'lg', label: 'Large' },
    { value: 'xl', label: 'Larger' },
    { value: 'xxl', label: 'Largest' },
  ]

  return (
    <section className="panel settings-section card" aria-labelledby="display-heading">
      <div className="panel-heading">
        <h3 id="display-heading">Display</h3>
        <p>Make text and controls easier to see and use.</p>
      </div>

      <div className="text-size-setting">
        <p className="field-label" id="glass-look-label">Glass look</p>
        <div className="display-size-options" role="group" aria-labelledby="glass-look-label">
          {(['tinted', 'clear'] as const).map((value) => (
            <GlassButton
              className="display-choice"
              key={value}
              type="button"
              aria-pressed={settings.lens === value}
              selected={settings.lens === value}
              onClick={() => void update('lens', value)}
            >
              {value === 'tinted' ? 'Tinted' : 'Clear'}
            </GlassButton>
          ))}
        </div>
      </div>

      <div className="text-size-setting">
        <p className="field-label" id="text-size-label">Text size</p>
        <div className="display-size-options" role="group" aria-labelledby="text-size-label">
          {textSizes.map(({ value, label }) => (
            <GlassButton
              className="display-choice"
              key={value}
              type="button"
              aria-pressed={settings.textSize === value}
              selected={settings.textSize === value}
              onClick={() => void update('textSize', value)}
            >
              {label}
            </GlassButton>
          ))}
        </div>
      </div>

      <GlassSwitch
        checked={settings.motion === 'reduced'}
        label="Calm motion"
        description="Reduce movement and stop the call-screen bell."
        onChange={(checked) => void update('motion', checked ? 'reduced' : 'normal')}
      />
      <GlassSwitch
        checked={settings.glass === 'simple'}
        label="Simple look"
        description="Use solid surfaces instead of transparency and blur."
        onChange={(checked) => void update('glass', checked ? 'simple' : 'standard')}
      />

      {message && <p className="settings-message" role="status">{message}</p>}
      {error && <p className="settings-message is-error" role="alert">{error}</p>}
    </section>
  )
}

function SettingsPage({
  wakeTime,
  sleepTime,
  onWakeChange,
  onSleepChange,
  storageProtected,
  onOpenSetup,
}: {
  wakeTime: string
  sleepTime: string
  onWakeChange: (value: string) => void
  onSleepChange: (value: string) => void
  storageProtected: boolean | null
  onOpenSetup: () => void
}) {
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  async function downloadBackup() {
    try {
      const backup = await exportAll()
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'medreminder-backup.json'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
      setError('')
      setMessage('Backup downloaded.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not export your backup.')
    }
  }

  async function restoreBackup(file: File | undefined) {
    if (!file) return
    try {
      const data: unknown = JSON.parse(await file.text())
      await importAll(data)
      await resetAlarmEngineAfterImport()
      await loadStore()
      window.dispatchEvent(new CustomEvent('medreminder:backup-imported'))
      setError('')
      setMessage('Backup restored. Your medications and history have been replaced with the backup.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not import that backup.')
    } finally {
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  return (
    <section className="settings-page" aria-labelledby="settings-heading">
      <div className="page-title-row">
        <div>
          <h2 id="settings-heading">Settings</h2>
          <p>Make reminders fit your day and keep your data safe.</p>
        </div>
      </div>

      <DisplaySettingsSection />

      <section className="panel settings-section card" aria-labelledby="setup-permissions-heading">
        <div className="panel-heading">
          <h3 id="setup-permissions-heading">Setup and permissions</h3>
          <p>Review alerts, sound, and screen settings at any time.</p>
        </div>
        <GlassButton className="secondary-button" type="button" onClick={onOpenSetup}>
          Setup and permissions
        </GlassButton>
      </section>

      <section className="panel settings-section card" aria-labelledby="routine-heading">
        <div className="panel-heading">
          <h3 id="routine-heading">Your day</h3>
          <p>Used to space out reminders for four or more doses.</p>
        </div>
        <div className="settings-fields">
          <label className="setting-field">
            <span>Wake up</span>
            <input type="time" value={wakeTime} onChange={(event) => onWakeChange(event.target.value)} />
          </label>
          <label className="setting-field">
            <span>Bedtime</span>
            <input type="time" value={sleepTime} onChange={(event) => onSleepChange(event.target.value)} />
          </label>
        </div>
      </section>

      <section className="panel settings-section card" aria-labelledby="backup-heading">
        <div className="panel-heading">
          <h3 id="backup-heading">Your data</h3>
          <p>Medications and history stay on this device unless you export them.</p>
        </div>
        <div className="backup-actions">
          <GlassButton className="secondary-button" type="button" onClick={() => void downloadBackup()}>
            Export backup
          </GlassButton>
          <GlassButton className="secondary-button" type="button" onClick={() => fileInput.current?.click()}>
            Import backup
          </GlassButton>
          <input
            ref={fileInput}
            className="sr-only"
            type="file"
            accept="application/json,.json"
            aria-label="Choose a MedReminder backup file"
            onChange={(event) => void restoreBackup(event.target.files?.[0])}
          />
        </div>
        <p className="storage-status" role="status">
          Storage: <strong>{storageProtected === null ? 'Checking…' : storageProtected ? 'Protected' : 'Not protected'}</strong>
        </p>
      </section>

      <VoiceLab />

      <section className="panel honest-limit card" aria-labelledby="limit-heading">
        <h3 id="limit-heading">About web reminders</h3>
        <p>
          A web app can only ring while this page or its installed app is running. Phones may suspend a closed
          page, so reminders are not guaranteed when the app is closed or the phone is locked. Reliable
          background alarms need a native Android app or a push server.
        </p>
      </section>

      {message && <p className="settings-message" role="status">{message}</p>}
      {error && <p className="settings-message is-error" role="alert">{error}</p>}
    </section>
  )
}

function CallScreen({ ringing }: { ringing: NonNullable<ReturnType<typeof getState>['ringing']> }) {
  const takenRef = useRef<HTMLButtonElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    takenRef.current?.focus()

    function trapFocus(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        void skipDose()
        return
      }
      if (event.key !== 'Tab') return
      const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('.call-overlay button:not([disabled])'))
      const first = buttons[0]
      const last = buttons[buttons.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }

    document.addEventListener('keydown', trapFocus)
    return () => {
      document.removeEventListener('keydown', trapFocus)
      document.body.style.overflow = previousOverflow
      previousFocus.current?.focus()
    }
  }, [])

  return (
    <div className="call-overlay" role="alertdialog" aria-modal="true" aria-labelledby="call-title" aria-describedby="call-subtitle">
      <div className="call-content pop-in">
        <div className="call-bell ring-wiggle">
          <Glass width="100%" height="100%" edge={0.07} bend={-160}><BellIcon /></Glass>
        </div>
        <p id="call-subtitle" className="call-kicker">Medication reminder</p>
        <h2 id="call-title">Time to take <span>{ringing.names}</span></h2>
        <div className="call-actions">
          <GlassButton ref={takenRef} className="call-taken" type="button" primary onClick={() => void takeDose()}>
            Taken
          </GlassButton>
          <GlassButton className="call-snooze" type="button" onClick={() => void snoozeDose()}>
            Snooze 10 min
          </GlassButton>
          <GlassButton className="call-skip" type="button" onClick={() => void skipDose()}>
            Skip this dose
          </GlassButton>
        </div>
      </div>
    </div>
  )
}

function App() {
  const state = useAppState()
  const [wakeTime, setWakeTime] = useState('07:00')
  const [sleepTime, setSleepTime] = useState('23:00')
  const [storageProtected, setStorageProtected] = useState<boolean | null>(null)
  const [startupError, setStartupError] = useState('')
  const [appError, setAppError] = useState('')
  const [setupOpen, setSetupOpen] = useState(false)
  const [setupDone, setSetupDone] = useState(false)
  const [soundTested, setSoundTested] = useState(false)
  const [continueWithoutNotifications, setContinueWithoutNotifications] = useState(false)
  const [notificationPermission, setNotificationPermission] = useState(currentNotificationPermission)
  const [notificationsWereGranted, setNotificationsWereGranted] = useState(false)

  useEffect(() => {
    let active = true
    let engineStarted = false
    async function start() {
      try {
        const [
          savedSetupDone,
          savedSoundTested,
          savedContinueWithoutNotifications,
          savedNotificationsWereGranted,
        ] = await Promise.all([
          getKv<boolean>('setupDone'),
          getKv<boolean>('soundTested'),
          getKv<boolean>('continueWithoutNotifications'),
          getKv<boolean>('notificationsWereGranted'),
        ])
        if (!active) return
        const permission = currentNotificationPermission()
        const continued = savedContinueWithoutNotifications === true
        const notificationState: SetupNotificationState = continued ? 'continued' : permission
        const alreadyComplete = !shouldShowSetup({
          setupDone: savedSetupDone === true,
          notif: notificationState,
          soundTested: savedSoundTested === true,
        })
        if (alreadyComplete && savedSetupDone !== true) await setKv('setupDone', true)
        const hadGrantedNotifications =
          savedNotificationsWereGranted === true || permission === 'granted'
        if (permission === 'granted' && savedNotificationsWereGranted !== true) {
          await setKv('notificationsWereGranted', true)
        }
        if (!active) return
        setSetupDone(alreadyComplete)
        setSoundTested(savedSoundTested === true)
        setContinueWithoutNotifications(continued)
        setNotificationPermission(permission)
        setNotificationsWereGranted(hadGrantedNotifications)
        if (
          !alreadyComplete &&
          !wasSetupDismissedThisSession() &&
          shouldShowSetup({
            setupDone: savedSetupDone === true,
            notif: notificationState,
            soundTested: savedSoundTested === true,
          })
        ) {
          setSetupOpen(true)
        }
        await loadStore()
        const [savedWake, savedSleep] = await Promise.all([
          getKv<string>('wakeTime'),
          getKv<string>('sleepTime'),
        ])
        if (!active) return
        setWakeTime(savedWake ?? '07:00')
        setSleepTime(savedSleep ?? '23:00')
        const storage = navigator.storage
        const existingProtection = await storage?.persisted?.()
        const protectedStorage = existingProtection || (await storage?.persist?.()) || false
        if (active) setStorageProtected(protectedStorage)
        await initializeAlarmEngine()
        engineStarted = true
      } catch (reason) {
        if (active) {
          setStartupError(
            reason instanceof Error ? reason.message : 'MedReminder could not load its saved data.',
          )
        }
      }
    }
    void start()
    const onBackupImported = () => {
      window.location.reload()
    }
    window.addEventListener('medreminder:backup-imported', onBackupImported)
    return () => {
      active = false
      window.removeEventListener('medreminder:backup-imported', onBackupImported)
      if (engineStarted) void stopAlarmEngine()
    }
  }, [])

  useEffect(() => {
    function refreshPermission() {
      const permission = currentNotificationPermission()
      setNotificationPermission(permission)
      if (permission === 'granted') {
        setNotificationsWereGranted(true)
        void setKv('notificationsWereGranted', true).catch((reason: unknown) => {
          setAppError(reason instanceof Error ? reason.message : 'Could not save notification permission.')
        })
      }
    }
    window.addEventListener('focus', refreshPermission)
    document.addEventListener('visibilitychange', refreshPermission)
    return () => {
      window.removeEventListener('focus', refreshPermission)
      document.removeEventListener('visibilitychange', refreshPermission)
    }
  }, [])

  const requestNotifications = useCallback(async () => {
    if (!('Notification' in window)) {
      setNotificationPermission('unsupported')
      return 'unsupported'
    }
    const permission = await Notification.requestPermission()
    setNotificationPermission(permission)
    if (permission === 'granted') {
      await setKv('notificationsWereGranted', true)
      setNotificationsWereGranted(true)
      if (continueWithoutNotifications) {
        await setKv('continueWithoutNotifications', false)
        setContinueWithoutNotifications(false)
      }
    }
    return permission
  }, [continueWithoutNotifications])

  const runSetupSoundTest = useCallback(async () => {
    unlockAlerts()
    await testCall()
    await setKv('soundTested', true)
    setSoundTested(true)
  }, [])

  const chooseContinueWithoutNotifications = useCallback(async () => {
    await setKv('continueWithoutNotifications', true)
    setContinueWithoutNotifications(true)
  }, [])

  const completeSetup = useCallback(() => {
    void setKv('setupDone', true)
      .then(() => {
        setSetupDone(true)
        setSetupOpen(false)
      })
      .catch((reason: unknown) => {
        setAppError(reason instanceof Error ? reason.message : 'Could not save setup completion.')
      })
  }, [])

  const dismissSetupForSession = useCallback(() => {
    try {
      window.sessionStorage.setItem('setupLater', 'true')
    } catch (reason) {
      setAppError(reason instanceof Error ? reason.message : 'Could not remember this setup dismissal.')
    }
    setSetupOpen(false)
  }, [])

  const openSetup = useCallback(() => {
    setSetupOpen(true)
  }, [])

  async function updateRoutine(key: 'wakeTime' | 'sleepTime', value: string) {
    try {
      await setKv(key, value)
      if (key === 'wakeTime') setWakeTime(value)
      else setSleepTime(value)
      setAppError('')
    } catch (reason) {
      setAppError(reason instanceof Error ? reason.message : 'Could not save your day settings.')
    }
  }

  async function updateTheme(theme: Theme) {
    try {
      await setTheme(theme)
      setAppError('')
    } catch (reason) {
      setAppError(reason instanceof Error ? reason.message : 'Could not save your theme preference.')
    }
  }

  if (!state.ready) {
    return (
      <div className="loading-shell" aria-label="Loading medication reminders" role="status">
        <span className="loading-mark" />
        <span>Loading your reminders…</span>
        {startupError && <p className="startup-error">{startupError}</p>}
      </div>
    )
  }

  return (
    <div className="app-shell">
      <Header
        active={state.tab}
        onChange={setTab}
        navigationVisible={!setupOpen}
        theme={state.theme}
        onThemeChange={(theme) => void updateTheme(theme)}
      />
      <main className="app-main">
        {!setupOpen && (
          <>
            {startupError && <p className="startup-error" role="alert">{startupError}</p>}
            {appError && <p className="startup-error" role="alert">{appError}</p>}
            {state.tab === 'medications' && (
              <MedicationsPage
                medications={state.meds}
                wakeTime={wakeTime}
                sleepTime={sleepTime}
                showAlertsOff={setupDone && notificationsWereGranted && notificationPermission !== 'granted'}
                onFixAlerts={openSetup}
              />
            )}
            {state.tab === 'history' && <HistoryPage logs={state.logs} />}
            {state.tab === 'settings' && (
              <SettingsPage
                wakeTime={wakeTime}
                sleepTime={sleepTime}
                onWakeChange={(value) => void updateRoutine('wakeTime', value)}
                onSleepChange={(value) => void updateRoutine('sleepTime', value)}
                storageProtected={storageProtected}
                onOpenSetup={openSetup}
              />
            )}
          </>
        )}
      </main>
      {setupOpen && (
        <SetupDialog
          open
          setupDone={setupDone}
          permission={notificationPermission}
          soundTested={soundTested}
          continueWithoutNotifications={continueWithoutNotifications}
          onRequestPermission={requestNotifications}
          onTestSound={runSetupSoundTest}
          onContinueWithoutNotifications={chooseContinueWithoutNotifications}
          onComplete={completeSetup}
          onLater={dismissSetupForSession}
        />
      )}
      {state.ringing && <CallScreen key={`${state.ringing.at}-${state.ringing.startedAt}`} ringing={state.ringing} />}
    </div>
  )
}

export default App
