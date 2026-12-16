import { execFileSync } from 'node:child_process'
import puppeteer from 'puppeteer-core'

const url = process.env.PERF_URL ?? 'https://med-reminder-ebon.vercel.app'
const mode = process.env.GLASS_QUALITY ?? 'light'
execFileSync('adb', ['forward', 'tcp:9222', 'localabstract:chrome_devtools_remote'], { stdio: 'inherit' })
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222' })
try {
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 })
  await page.goto(url, { waitUntil: 'networkidle2' })
  await page.evaluate((quality) => localStorage.setItem('glassQuality', quality), mode)
  await page.reload({ waitUntil: 'networkidle2' })
  await page.evaluate(async () => {
    const open = indexedDB.open('medreminder', 1)
    await new Promise((resolve, reject) => { open.onsuccess = resolve; open.onerror = reject })
    const db = open.result
    const tx = db.transaction(['meds', 'kv'], 'readwrite')
    const store = tx.objectStore('meds')
    const names = ['Cetirizine', 'Metformin', 'Vitamin D', 'Losartan', 'Aspirin', 'Atorvastatin', 'Omeprazole', 'Calcium']
    const date = new Date().toISOString().slice(0, 10)
    names.forEach((name, index) => store.put({ id: `device-perf-${index}`, name, times: ['08:00', '13:00', '20:00'], startDate: date, durationDays: 30, createdAt: Date.now() }))
    tx.objectStore('kv').put(true, 'setupDone')
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = reject })
  })
  await page.reload({ waitUntil: 'networkidle2' })
  const metrics = await page.evaluate(async () => {
    const deltas = []
    await new Promise((resolve) => { let last; let count = 0; const sample = (time) => { if (last !== undefined) deltas.push(time - last); last = time; if (++count < 31) requestAnimationFrame(sample); else resolve() }; requestAnimationFrame(sample) })
    deltas.sort((a, b) => a - b)
    const interval = deltas[Math.floor(deltas.length / 2)]
    const frames = []
    const end = performance.now() + 3000
    await new Promise((resolve) => { let last; const sample = (time) => { if (last !== undefined) frames.push(time - last); last = time; window.scrollBy(0, 5); if (time < end) requestAnimationFrame(sample); else resolve() }; requestAnimationFrame(sample) })
    const sorted = [...frames].sort((a, b) => a - b)
    return { refreshHz: +(1000 / interval).toFixed(1), avgFps: +(1000 / (frames.reduce((sum, value) => sum + value, 0) / frames.length)).toFixed(1), p95Ms: +sorted[Math.floor(sorted.length * .95)].toFixed(2), droppedFrames: frames.filter((value) => value > interval * 1.5).length, totalFrames: frames.length, glass: document.querySelectorAll('.glass-surface').length }
  })
  console.log(JSON.stringify({ mode, url, ...metrics }, null, 2))
} finally {
  browser.disconnect()
}
