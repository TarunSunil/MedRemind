import { getKv, setKv } from './db'
import { nextDose } from './lib/schedule'
import { spokenName } from './lib/pronounce'
import { pickVoice } from './lib/voice'
import { getState, recordDose, updateAlarmState } from './store'
import type { DoseStatus, OneOff, Ringing } from './types'

let lastCheck = Date.now()
let oneOff: OneOff | null = null
let ringing: Ringing | null = null
let tickTimeout: number | undefined
let engineStarted = false
let ringTimeout: number | undefined
let toneInterval: number | undefined
let voiceInterval: number | undefined
let speechRunId = 0
let vibrationInterval: number | undefined
let toneIndex = 0
let ticking = false
let audioContext: AudioContext | undefined
const oscillators = new Set<OscillatorNode>()
let wakeLock: { release: () => Promise<void> } | undefined
let keepScreenOn = false

type WakeLockNavigator = Navigator & {
  wakeLock?: {
    request: (type: 'screen') => Promise<{ release: () => Promise<void> }>
  }
}

function persistAlarmState() {
  updateAlarmState(oneOff, ringing)
  return Promise.all([
    setKv('lastCheck', lastCheck),
    setKv('oneOff', oneOff),
    setKv('ringing', ringing),
  ])
}

function medicineNames(ids: string[]) {
  const medicines = getState().meds.filter((medication) => ids.includes(medication.id))
  return medicines.map((medication) => medication.name).join(' and ') || 'your medication'
}

async function logDose(ids: string[], at: number, status: DoseStatus) {
  const medicines = getState().meds.filter((medication) => ids.includes(medication.id))
  for (const medication of medicines) {
    await recordDose({
      medId: medication.id,
      medName: medication.name,
      scheduledAt: at,
      status,
    })
  }
}

function ensureAudioContext() {
  if (!audioContext) {
    const AudioContextConstructor =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (AudioContextConstructor) audioContext = new AudioContextConstructor()
  }
  if (audioContext?.state === 'suspended') {
    void audioContext.resume().catch((error: unknown) => {
      console.warn('Audio could not be resumed.', error)
    })
  }
}

export function unlockAlerts() {
  ensureAudioContext()
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel()
    const unlock = new SpeechSynthesisUtterance(' ')
    window.speechSynthesis.speak(unlock)
    window.speechSynthesis.cancel()
  }
}

function ringTone() {
  if (!audioContext || audioContext.state !== 'running') return
  const oscillator = audioContext.createOscillator()
  const gain = audioContext.createGain()
  const now = audioContext.currentTime
  oscillator.type = 'sine'
  oscillator.frequency.value = toneIndex++ % 2 === 0 ? 880 : 660
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(0.12, now + 0.035)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.37)
  oscillator.connect(gain)
  gain.connect(audioContext.destination)
  oscillators.add(oscillator)
  oscillator.start(now)
  oscillator.stop(now + 0.4)
  oscillator.onended = () => {
    oscillators.delete(oscillator)
    oscillator.disconnect()
    gain.disconnect()
  }
}

async function getSpeechPreferences() {
  const [savedVoice, savedRate] = await Promise.all([
    getKv<string>('speechVoice'),
    getKv<number>('speechRate'),
  ])
  const online = typeof navigator === 'undefined' ? true : navigator.onLine
  const voice = await pickVoice(savedVoice || undefined, online)
  const rate =
    typeof savedRate === 'number' && Number.isFinite(savedRate)
      ? Math.min(1.2, Math.max(0.6, savedRate))
      : 0.85
  return { voice, rate }
}

export async function previewSpeech(text: string, rate?: number) {
  if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    throw new Error('Speech playback is not available in this browser.')
  }
  if (!text.trim()) throw new Error('Enter some text to hear a preview.')

  const preferences = await getSpeechPreferences()
  await new Promise<void>((resolve, reject) => {
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.rate = rate ?? preferences.rate
    if (preferences.voice) utterance.voice = preferences.voice
    utterance.onend = () => resolve()
    utterance.onerror = (event) => reject(new Error(`Speech playback failed: ${event.error}.`))
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)
  })
}

export function previewMedication(name: string, say?: string) {
  return previewSpeech(spokenName(name, say))
}

async function speakReminder() {
  if (!ringing || !('speechSynthesis' in window)) return
  const active = ringing
  const runId = ++speechRunId
  window.speechSynthesis.cancel()
  let preferences: Awaited<ReturnType<typeof getSpeechPreferences>>
  try {
    preferences = await getSpeechPreferences()
  } catch (error) {
    console.warn('Saved speech preferences could not be loaded.', error)
    preferences = { voice: undefined, rate: 0.85 }
  }
  if (
    runId !== speechRunId ||
    ringing?.startedAt !== active.startedAt ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    return
  }

  const names = getState().meds
    .filter((medication) => active.ids.includes(medication.id))
    .map((medication) => spokenName(medication.name, medication.say))
  const spokenNames = names.length > 0 ? names : ['your medication']
  const phrases: Array<{ text: string; rate: number }> = [
    { text: 'Time to take', rate: 0.95 },
  ]
  spokenNames.forEach((name, index) => {
    if (index > 0) phrases.push({ text: 'and', rate: preferences.rate })
    phrases.push({ text: name, rate: preferences.rate })
  })

  let phraseIndex = 0
  const speakNext = () => {
    if (
      runId !== speechRunId ||
      ringing?.startedAt !== active.startedAt ||
      phraseIndex >= phrases.length
    ) {
      return
    }

    const phrase = phrases[phraseIndex++]
    let continued = false
    const continueAfterPause = () => {
      if (continued) return
      continued = true
      window.setTimeout(speakNext, 180)
    }
    try {
      const utterance = new SpeechSynthesisUtterance(phrase.text)
      utterance.rate = phrase.rate
      if (preferences.voice) utterance.voice = preferences.voice
      utterance.onend = continueAfterPause
      utterance.onerror = (event) => {
        console.warn('Medication reminder speech failed.', event.error)
        continueAfterPause()
      }
      window.speechSynthesis.speak(utterance)
    } catch (error) {
      console.warn('Medication reminder speech failed.', error)
      continueAfterPause()
    }
  }

  speakNext()
}

async function requestWakeLock() {
  if (!keepScreenOn || document.visibilityState !== 'visible') return
  const capableNavigator = navigator as WakeLockNavigator
  if (!capableNavigator.wakeLock) return
  try {
    wakeLock = await capableNavigator.wakeLock.request('screen')
  } catch (error) {
    console.warn('Screen wake lock could not be requested.', error)
  }
}

async function releaseWakeLock() {
  if (!wakeLock) return
  const current = wakeLock
  wakeLock = undefined
  try {
    await current.release()
  } catch (error) {
    console.warn('Screen wake lock could not be released.', error)
  }
}

async function showReminderNotification() {
  if (
    document.visibilityState === 'visible' ||
    !('Notification' in window) ||
    Notification.permission !== 'granted' ||
    !('serviceWorker' in navigator)
  ) {
    return
  }
  const registration = await navigator.serviceWorker.getRegistration()
  const notificationOptions: NotificationOptions & {
    renotify?: boolean
    actions?: Array<{ action: string; title: string }>
  } = {
    body: `Time to take ${ringing?.names ?? 'your medication'}`,
    tag: 'med-call',
    renotify: true,
    requireInteraction: true,
    actions: [
      { action: 'taken', title: 'Taken' },
      { action: 'snooze', title: 'Snooze 10 min' },
    ],
  }
  await registration?.showNotification('Medication reminder', notificationOptions)
}

function stopRingEffects() {
  speechRunId += 1
  if (ringTimeout !== undefined) window.clearTimeout(ringTimeout)
  if (toneInterval !== undefined) window.clearInterval(toneInterval)
  if (voiceInterval !== undefined) window.clearInterval(voiceInterval)
  if (vibrationInterval !== undefined) window.clearInterval(vibrationInterval)
  ringTimeout = undefined
  toneInterval = undefined
  voiceInterval = undefined
  vibrationInterval = undefined
  oscillators.forEach((oscillator) => oscillator.stop())
  oscillators.clear()
  if ('speechSynthesis' in window) window.speechSynthesis.cancel()
  if ('vibrate' in navigator) navigator.vibrate(0)
  if ('serviceWorker' in navigator) {
    void navigator.serviceWorker
      .getRegistration()
      .then((registration) => registration?.getNotifications({ tag: 'med-call' }))
      .then((notifications) => notifications?.forEach((notification) => notification.close()))
      .catch((error: unknown) => {
        console.warn('Reminder notification could not be closed.', error)
      })
  }
}

async function timeoutRing() {
  const expired = ringing
  if (!expired) return
  ringing = null
  stopRingEffects()
  if (expired.attempt < 2) {
    oneOff = { at: Date.now() + 5 * 60_000, ids: expired.ids, attempt: expired.attempt + 1 }
  } else {
    oneOff = null
    await logDose(expired.ids, expired.at, 'MISSED')
  }
  await persistAlarmState()
}

async function startRing(ids: string[], at: number, attempt: number, startedAt = Date.now()) {
  ringing = { ids, names: medicineNames(ids), at, attempt, startedAt }
  oneOff = null
  await persistAlarmState()

  ensureAudioContext()
  ringTone()
  toneInterval = window.setInterval(ringTone, 800)
  speakReminder()
  voiceInterval = window.setInterval(speakReminder, 8_000)
  if ('vibrate' in navigator) {
    navigator.vibrate([800, 800, 800, 800])
    vibrationInterval = window.setInterval(() => navigator.vibrate([800, 800, 800, 800]), 4_000)
  }
  if (keepScreenOn) await requestWakeLock()
  void showReminderNotification().catch((error: unknown) => {
    console.warn('Reminder notification could not be shown.', error)
  })

  const remaining = Math.max(0, 60_000 - (Date.now() - startedAt))
  ringTimeout = window.setTimeout(() => void timeoutRing(), remaining)
}

export async function tick() {
  if (ringing || ticking) {
    scheduleNextTick()
    return
  }
  ticking = true
  try {
    const now = Date.now()

    while (true) {
      const due = nextDose(getState().meds, lastCheck)
      if (!due || due.at > now) break
      lastCheck = due.at
      await setKv('lastCheck', lastCheck)
      if (now - due.at > 10 * 60_000) {
        await logDose(
          due.meds.map((medication) => medication.id),
          due.at,
          'MISSED',
        )
        continue
      }
      await startRing(
        due.meds.map((medication) => medication.id),
        due.at,
        0,
      )
      return
    }

    if (oneOff && oneOff.at <= now) {
      const reminder = oneOff
      oneOff = null
      await persistAlarmState()
      await startRing(reminder.ids, reminder.at, reminder.attempt)
    }
  } finally {
    ticking = false
    scheduleNextTick()
  }
}

function scheduleNextTick() {
  if (tickTimeout !== undefined) window.clearTimeout(tickTimeout)
  tickTimeout = undefined
  if (!engineStarted || ringing) return
  const medicationDue = nextDose(getState().meds, lastCheck)?.at
  const dueAt = oneOff ? Math.min(medicationDue ?? Infinity, oneOff.at) : medicationDue
  const delay = Math.max(100, Math.min(60_000, dueAt === undefined ? 60_000 : dueAt - Date.now()))
  tickTimeout = window.setTimeout(() => {
    tickTimeout = undefined
    void tick()
  }, delay)
}

export function rescheduleAlarmCheck() {
  scheduleNextTick()
}

export async function initializeAlarmEngine() {
  lastCheck = (await getKv<number>('lastCheck')) ?? Date.now()
  oneOff = (await getKv<OneOff | null>('oneOff')) ?? null
  ringing = (await getKv<Ringing | null>('ringing')) ?? null
  keepScreenOn = (await getKv<boolean>('keepScreenOn')) ?? false
  updateAlarmState(oneOff, null)

  if (ringing) {
    const previous = ringing
    if (Date.now() - previous.startedAt >= 60_000) {
      ringing = previous
      await timeoutRing()
    } else {
      ringing = null
      await startRing(previous.ids, previous.at, previous.attempt, previous.startedAt)
    }
  }

  void requestWakeLock()
  engineStarted = true
  window.addEventListener('focus', runTick)
  window.addEventListener('pageshow', runTick)
  document.addEventListener('visibilitychange', onVisibilityChange)
  document.addEventListener('pointerdown', unlockAlerts, { once: true, passive: true })
  navigator.serviceWorker?.addEventListener('message', onWorkerMessage)
  await tick()

  const action = new URLSearchParams(window.location.search).get('action')
  if (action) {
    await handleNotificationAction(action)
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`)
  }
}

function runTick() {
  void tick()
}

function onVisibilityChange() {
  if (document.visibilityState === 'visible') {
    void requestWakeLock()
    void tick()
  }
}

function onWorkerMessage(event: MessageEvent<{ type?: string; action?: string }>) {
  if (event.data?.type === 'med-action' && event.data.action) {
    void handleNotificationAction(event.data.action)
  }
}

export async function handleNotificationAction(action: string) {
  if (action === 'taken') await answerRing('TAKEN')
  else if (action === 'snooze') await snoozeRing()
  else if (action === 'skip') await answerRing('SKIPPED')
}

async function answerRing(status: 'TAKEN' | 'SKIPPED') {
  const active = ringing
  if (!active) return
  stopRingEffects()
  ringing = null
  oneOff = null
  await logDose(active.ids, active.at, status)
  await persistAlarmState()
  scheduleNextTick()
}

async function snoozeRing() {
  const active = ringing
  if (!active) return
  stopRingEffects()
  ringing = null
  oneOff = { at: Date.now() + 10 * 60_000, ids: active.ids, attempt: 0 }
  await logDose(active.ids, active.at, 'SNOOZED')
  await persistAlarmState()
  scheduleNextTick()
}

export const takeDose = () => answerRing('TAKEN')
export const skipDose = () => answerRing('SKIPPED')
export const snoozeDose = () => snoozeRing()

export async function testCall() {
  const firstMedication = getState().meds[0]
  oneOff = {
    at: Date.now() + 10_000,
    ids: firstMedication ? [firstMedication.id] : [],
    attempt: 2,
  }
  await persistAlarmState()
  scheduleNextTick()
}

export async function prepareForMedicationAdd() {
  await tick()
  lastCheck = Math.max(lastCheck, Date.now())
  await setKv('lastCheck', lastCheck)
  scheduleNextTick()
}

export async function removeMedicationFromAlarms(id: string) {
  const remaining = oneOff?.ids.filter((medicationId) => medicationId !== id) ?? []
  oneOff = oneOff && remaining.length > 0 ? { ...oneOff, ids: remaining } : null
  if (ringing?.ids.includes(id)) {
    const ids = ringing.ids.filter((medicationId) => medicationId !== id)
    if (ids.length === 0) {
      stopRingEffects()
      ringing = null
    } else {
      ringing = { ...ringing, ids, names: medicineNames(ids) }
    }
  }
  await persistAlarmState()
  scheduleNextTick()
}

export async function setKeepScreenOn(enabled: boolean) {
  keepScreenOn = enabled
  await setKv('keepScreenOn', enabled)
  if (enabled) await requestWakeLock()
  else await releaseWakeLock()
}

export async function stopAlarmEngine() {
  engineStarted = false
  if (tickTimeout !== undefined) window.clearTimeout(tickTimeout)
  tickTimeout = undefined
  window.removeEventListener('focus', runTick)
  window.removeEventListener('pageshow', runTick)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  navigator.serviceWorker?.removeEventListener('message', onWorkerMessage)
  stopRingEffects()
  await releaseWakeLock()
  if (audioContext) {
    await audioContext.close()
    audioContext = undefined
  }
}

export async function resetAlarmEngineAfterImport() {
  stopRingEffects()
  ringing = null
  oneOff = null
  lastCheck = Date.now()
  await persistAlarmState()
  scheduleNextTick()
}
