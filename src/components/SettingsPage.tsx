import { useRef, useState } from 'react'
import { exportAll, importAll } from '../db'
import { resetAlarmEngineAfterImport } from '../engine'
import { loadStore } from '../store'
import { PlainButton } from './Controls'
import DisplaySettingsSection from './DisplaySettingsSection'
import VoiceLab from './VoiceLab'
export default function SettingsPage({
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
        <PlainButton className="secondary-button" type="button" onClick={onOpenSetup}>
          Setup and permissions
        </PlainButton>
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
          <PlainButton className="secondary-button" type="button" onClick={() => void downloadBackup()}>
            Export backup
          </PlainButton>
          <PlainButton className="secondary-button" type="button" onClick={() => fileInput.current?.click()}>
            Import backup
          </PlainButton>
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

      <details className="settings-section settings-disclosure">
        <summary><span>Voice Lab</span><span className="sub">Pronunciation and speech preferences</span></summary>
        <VoiceLab />
      </details>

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

