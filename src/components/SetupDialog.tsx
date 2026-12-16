import { useEffect, useRef, useState } from 'react'
import { getKv } from '../db'
import { PlainButton, PlainSwitch } from './Controls'
import { setKeepScreenOn } from '../engine'
import { shouldShowSetup, type SetupNotificationState } from '../lib/setup'
import { Check } from '@phosphor-icons/react/dist/csr/Check'

export default function SetupDialog({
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
      <div className="setup-dialog-surface">
        <div className="setup-dialog-content">
          <div className="panel-heading">
            <h2 id="setup-heading">One-time setup</h2>
            <p>Set up alerts and sound for your medication reminders.</p>
          </div>
          <ol className="setup-actions">
            {permission !== 'unsupported' && (
              <li className="setup-step">
                <span className={`setup-number${permission === 'granted' || continueWithoutNotifications ? ' is-done' : ''}`} aria-hidden="true">
                  {permission === 'granted' || continueWithoutNotifications ? <Check weight="light" aria-label="Done" /> : '1'}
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
                      <PlainButton
                        ref={firstActionRef}
                        className="secondary-button"
                        type="button"
                        disabled={busy}
                        onClick={() => void chooseContinueWithoutNotifications()}
                      >
                        Continue without notifications
                      </PlainButton>
                    </>
                  ) : (
                    <PlainButton
                      ref={firstActionRef}
                      className="secondary-button"
                      type="button"
                      disabled={busy}
                      primary
                      onClick={() => void enableNotifications()}
                    >
                      Allow notifications
                    </PlainButton>
                  )}
                </div>
              </li>
            )}
            <li className="setup-step">
              <span className={`setup-number${soundTested ? ' is-done' : ''}`} aria-hidden="true">
                {soundTested ? <Check weight="light" aria-label="Done" /> : permission === 'unsupported' ? '1' : '2'}
              </span>
              <div className="setup-step-content">
                <h3>Test sound and voice</h3>
                <p>{soundTested ? 'Sound test completed.' : 'A test call will ring in 10 seconds.'}</p>
                <PlainButton
                  ref={permission === 'unsupported' || permission === 'granted' || continueWithoutNotifications ? firstActionRef : undefined}
                  className="secondary-button"
                  type="button"
                  disabled={busy || allSet}
                  primary
                  onClick={() => void runSoundTest()}
                >
                  {soundTested ? 'Test again' : 'Test sound and voice'}
                </PlainButton>
              </div>
            </li>
            <li className="setup-step setup-switch-step">
              <span className={`setup-number${keepOn ? ' is-done' : ''}`} aria-hidden="true">
                {keepOn ? <Check weight="light" aria-label="Done" /> : '3'}
              </span>
              <PlainSwitch
                checked={keepOn}
                label="Keep screen on while MedReminder is open"
                description="Recommended while using MedReminder."
                onChange={(checked) => void toggleKeepOn(checked)}
              />
            </li>
          </ol>
          <p className="setup-tip">To install the app, open the Chrome menu and choose Install app.</p>
          {allSet && <p className="inline-message" role="status"><Check weight="light" aria-hidden="true" /> All set</p>}
          {message && <p className="inline-message" role="status">{message}</p>}
          <div className="setup-dialog-actions">
            <PlainButton className="text-button" type="button" onClick={onLater}>Later</PlainButton>
          </div>
        </div>
      </div>
    </dialog>
  )
}

