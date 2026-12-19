import { execFileSync } from 'node:child_process'
import puppeteer from 'puppeteer-core'

const url = process.env.PERF_URL ?? 'https://med-reminder-ebon.vercel.app'
const mode = process.env.GLASS_QUALITY === 'full' ? 'full' : 'light'
const medicationNames = ['Cetirizine', 'Metformin', 'Vitamin D', 'Losartan', 'Aspirin', 'Atorvastatin', 'Omeprazole', 'Calcium']
const medicationTimes = ['08:00', '13:00', '20:00']
const idPrefix = 'device-perf-'
const dueGuardMs = 5 * 60 * 1000
let browser
let page
let previousState
let setupDoneCreated = false

try {
  execFileSync('adb', ['forward', 'tcp:9222', 'localabstract:chrome_devtools_remote'], { stdio: 'inherit' })
  browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222' })
  page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 })
  await page.goto(url, { waitUntil: 'networkidle2' })

  previousState = await page.evaluate(async () => {
    const open = indexedDB.open('medreminder', 1)
    await new Promise((resolve, reject) => { open.onsuccess = resolve; open.onerror = reject })
    const db = open.result
    const tx = db.transaction('kv', 'readonly')
    const done = new Promise((resolve, reject) => {
      tx.oncomplete = resolve
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
    })
    const read = (request) => new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const store = tx.objectStore('kv')
    const setupDoneRequest = store.get('setupDone')
    const setupDoneKeyRequest = store.getKey('setupDone')
    const glassQualityRequest = store.get('glassQuality')
    const glassQualityKeyRequest = store.getKey('glassQuality')
    const [setupDone, setupDoneKey, glassQuality, glassQualityKey] = await Promise.all([
      read(setupDoneRequest),
      read(setupDoneKeyRequest),
      read(glassQualityRequest),
      read(glassQualityKeyRequest),
    ])
    await done
    db.close()
    return {
      setupDoneExists: setupDoneKey !== undefined,
      setupDone,
      glassQualityExists: glassQualityKey !== undefined,
      glassQuality,
      glassQualityLocalStorage: localStorage.getItem('glassQuality'),
    }
  })

  const phoneDueSoon = await page.evaluate(({ names, times, windowMs }) => {
    const now = new Date()
    const due = []
    for (const name of names) {
      for (const time of times) {
        const [hour, minute] = time.split(':').map(Number)
        const candidate = new Date(now)
        candidate.setHours(hour, minute, 0, 0)
        const delta = candidate.getTime() - now.getTime()
        if (delta >= 0 && delta <= windowMs) due.push(`${name} at ${time}`)
      }
    }
    return due
  }, { names: medicationNames, times: medicationTimes, windowMs: dueGuardMs })
  if (phoneDueSoon.length > 0) {
    throw new Error(`Refusing device run: seeded dose(s) due within 5 minutes on the phone: ${phoneDueSoon.join(', ')}`)
  }

  await page.evaluate((quality) => localStorage.setItem('glassQuality', quality), mode)
  await page.reload({ waitUntil: 'networkidle2' })
  setupDoneCreated = await page.evaluate(async ({ names, times, prefix }) => {
    const open = indexedDB.open('medreminder', 1)
    await new Promise((resolve, reject) => { open.onsuccess = resolve; open.onerror = reject })
    const db = open.result
    const tx = db.transaction(['meds', 'kv'], 'readwrite')
    const done = new Promise((resolve, reject) => {
      tx.oncomplete = resolve
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
    })
    const read = (request) => new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const meds = tx.objectStore('meds')
    const kv = tx.objectStore('kv')
    const setupDoneKeyRequest = kv.getKey('setupDone')
    const today = new Date()
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    names.forEach((name, index) => meds.put({ id: `${prefix}${index}`, name, times, startDate: date, durationDays: 30, createdAt: Date.now() }))
    const setupDoneExists = await read(setupDoneKeyRequest) !== undefined
    if (!setupDoneExists) kv.put(true, 'setupDone')
    await done
    db.close()
    return !setupDoneExists
  }, { names: medicationNames, times: medicationTimes, prefix: idPrefix })

  await page.reload({ waitUntil: 'networkidle2' })
  const metrics = await page.evaluate(async () => {
    const deltas = []
    await new Promise((resolve) => { let last; let count = 0; const sample = (time) => { if (last !== undefined) deltas.push(time - last); last = time; if (++count < 31) requestAnimationFrame(sample); else resolve() }; requestAnimationFrame(sample) })
    deltas.sort((a, b) => a - b)
    const interval = deltas[Math.floor(deltas.length / 2)]
    const frames = []
    const end = performance.now() + 3000
    await new Promise((resolve) => { let last; const sample = (time) => { if (last !== undefined) frames.push(time - last); last = time; (document.querySelector('.pane:not([inert])') ?? window).scrollBy(0, 5); if (time < end) requestAnimationFrame(sample); else resolve() }; requestAnimationFrame(sample) })
    const sorted = [...frames].sort((a, b) => a - b)
    return { refreshHz: +(1000 / interval).toFixed(1), avgFps: +(1000 / (frames.reduce((sum, value) => sum + value, 0) / frames.length)).toFixed(1), p95Ms: +sorted[Math.floor(sorted.length * .95)].toFixed(2), droppedFrames: frames.filter((value) => value > interval * 1.5).length, totalFrames: frames.length, glass: document.querySelectorAll('.glass-surface').length }
  })
  console.log(JSON.stringify({ mode, url, ...metrics }, null, 2))
} finally {
  let cleanup = {
    deletedMedicationIds: [],
    setupDoneDeleted: false,
    glassQualityLocalStorageRestored: false,
    glassQualityIndexedDBRestored: false,
    reloaded: false,
  }
  try {
    if (page && previousState) {
      cleanup = await page.evaluate(async ({ prefix, setupDoneCreatedByScript, prior }) => {
        const open = indexedDB.open('medreminder', 1)
        await new Promise((resolve, reject) => { open.onsuccess = resolve; open.onerror = reject })
        const db = open.result
        const tx = db.transaction(['meds', 'kv'], 'readwrite')
        const done = new Promise((resolve, reject) => {
          tx.oncomplete = resolve
          tx.onerror = () => reject(tx.error)
          tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
        })
        const read = (request) => new Promise((resolve, reject) => {
          request.onsuccess = () => resolve(request.result)
          request.onerror = () => reject(request.error)
        })
        const meds = tx.objectStore('meds')
        const kv = tx.objectStore('kv')
        const allMedsRequest = meds.getAll()
        const allMeds = await read(allMedsRequest)
        const deletedMedicationIds = allMeds.filter((medicine) => typeof medicine.id === 'string' && medicine.id.startsWith(prefix)).map((medicine) => medicine.id)
        deletedMedicationIds.forEach((id) => meds.delete(id))

        if (setupDoneCreatedByScript) kv.delete('setupDone')
        if (prior.glassQualityExists) kv.put(prior.glassQuality, 'glassQuality')
        else kv.delete('glassQuality')
        if (prior.glassQualityLocalStorage === null) localStorage.removeItem('glassQuality')
        else localStorage.setItem('glassQuality', prior.glassQualityLocalStorage)

        await done
        db.close()
        return {
          deletedMedicationIds,
          setupDoneDeleted: setupDoneCreatedByScript,
          setupDonePreserved: prior.setupDoneExists && !setupDoneCreatedByScript,
          glassQualityLocalStorageRestored: true,
          glassQualityIndexedDBRestored: true,
          reloaded: false,
        }
      }, { prefix: idPrefix, setupDoneCreatedByScript: setupDoneCreated, prior: previousState })

      if (page.url() !== 'about:blank') {
        await page.reload({ waitUntil: 'networkidle2' })
        cleanup.reloaded = true
      }
    }
  } catch (error) {
    console.error('Device benchmark cleanup failed:', error)
    cleanup.error = error instanceof Error ? error.message : String(error)
  } finally {
    console.log('Device benchmark cleanup:', JSON.stringify(cleanup))
    browser?.disconnect()
  }
}
