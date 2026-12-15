import {
  useCallback,
  useEffect,
  useState,
} from 'react'
import { getKv, setKv } from './db'
import SetupDialog from './components/SetupDialog'
import MedicationsPage from './components/MedicationsPage'
import HistoryPage from './components/HistoryPage'
import SettingsPage from './components/SettingsPage'
import CallScreen from './components/CallScreen'
import TabBar from './components/TabBar'
import {
  initializeAlarmEngine,
  stopAlarmEngine,
  testCall,
  unlockAlerts,
} from './engine'
import { scheduleIdleTask } from './lib/idle'
import { shouldShowSetup, type SetupNotificationState } from './lib/setup'
import {
  loadStore,
  readCachedNextReminder,
  selectReady,
  selectRinging,
  selectTab,
  selectTheme,
  setTab,
  setTheme,
  useStoreSelector,
} from './store'
import type { Tab, Theme } from './types'

function Header({
  active,
  onChange,
  theme,
  onThemeChange,
}: {
  active: Tab
  onChange: (tab: Tab) => void
  theme: Theme
  onThemeChange: (theme: Theme) => void
}) {
  return (
    <header className="app-header">
      <h1>Medication reminders</h1>
      <div className="header-controls">
        <TabBar active={active} onChange={onChange} />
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

function App() {
  const ready = useStoreSelector(selectReady)
  const theme = useStoreSelector(selectTheme)
  const tab = useStoreSelector(selectTab)
  const ringing = useStoreSelector(selectRinging)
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
  const [startupResolved, setStartupResolved] = useState(false)
  const [cachedReminder] = useState(readCachedNextReminder)

  useEffect(() => {
    let active = true
    let engineStarted = false
    let cancelIdle = () => {}
    async function start() {
      try {
        const [
          savedSetupDone,
          savedSoundTested,
          savedContinueWithoutNotifications,
          savedNotificationsWereGranted,
          savedWake,
          savedSleep,
          existingProtection,
        ] = await Promise.all([
          getKv<boolean>('setupDone'),
          getKv<boolean>('soundTested'),
          getKv<boolean>('continueWithoutNotifications'),
          getKv<boolean>('notificationsWereGranted'),
          getKv<string>('wakeTime'),
          getKv<string>('sleepTime'),
          navigator.storage?.persisted?.() ?? Promise.resolve(false),
          loadStore(),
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
        const setupWrites: Promise<unknown>[] = []
        if (alreadyComplete && savedSetupDone !== true) setupWrites.push(setKv('setupDone', true))
        const hadGrantedNotifications = savedNotificationsWereGranted === true || permission === 'granted'
        if (permission === 'granted' && savedNotificationsWereGranted !== true) {
          setupWrites.push(setKv('notificationsWereGranted', true))
        }
        await Promise.all(setupWrites)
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
        ) setSetupOpen(true)
        setWakeTime(savedWake ?? '07:00')
        setSleepTime(savedSleep ?? '23:00')
        setStorageProtected(existingProtection)
        setStartupResolved(true)
        cancelIdle = scheduleIdleTask(() => {
          if (!active) return
          const persistTask = existingProtection
            ? Promise.resolve(true)
            : Promise.resolve().then(() => navigator.storage?.persist?.() ?? false)
          void Promise.allSettled([persistTask, initializeAlarmEngine()]).then(([persistResult, engineResult]) => {
            if (persistResult.status === 'fulfilled' && active) {
              setStorageProtected(existingProtection || persistResult.value)
            }
            if (engineResult.status === 'fulfilled') {
              if (active) engineStarted = true
              else void stopAlarmEngine()
            } else if (active) {
              setAppError(engineResult.reason instanceof Error ? engineResult.reason.message : 'Could not start medication reminders.')
            }
          })
        }, 1_200)
      } catch (reason) {
        if (active) {
          setStartupResolved(true)
          setStartupError(reason instanceof Error ? reason.message : 'MedReminder could not load its saved data.')
        }
      }
    }
    void start()
    const onBackupImported = () => window.location.reload()
    window.addEventListener('medreminder:backup-imported', onBackupImported)
    return () => {
      active = false
      cancelIdle()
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

  if (!ready || !startupResolved) {
    return (
      <div className="loading-shell" aria-label="Loading medication reminders" role="status">
        <span className="loading-mark" />
        <span>Loading your reminders…</span>
        {cachedReminder && (
          <p className="loading-next-reminder">
            Next reminder: <strong>{new Date(cachedReminder.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</strong> · {cachedReminder.names}
          </p>
        )}
        {startupError && <p className="startup-error">{startupError}</p>}
      </div>
    )
  }

  return (
    <div className="app-shell">
      {!setupOpen && (
        <Header
          active={tab}
          onChange={setTab}
          theme={theme}
          onThemeChange={(theme) => void updateTheme(theme)}
        />
      )}
      <main className="app-main">
        {!setupOpen && (
          <>
            {startupError && <p className="startup-error" role="alert">{startupError}</p>}
            {appError && <p className="startup-error" role="alert">{appError}</p>}
            {tab === 'medications' && (
              <MedicationsPage
                wakeTime={wakeTime}
                sleepTime={sleepTime}
                showAlertsOff={setupDone && notificationsWereGranted && notificationPermission !== 'granted'}
                onFixAlerts={openSetup}
              />
            )}
            {tab === 'history' && <HistoryPage />}
            {tab === 'settings' && (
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
      {ringing && <CallScreen key={`${ringing.at}-${ringing.startedAt}`} ringing={ringing} />}
    </div>
  )
}

export default App
