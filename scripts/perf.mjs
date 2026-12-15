import puppeteer from 'puppeteer-core'
import chromium from '@sparticuz/chromium'
import { existsSync } from 'node:fs'

const url = process.env.PERF_URL ?? 'http://127.0.0.1:5173'
const candidatePath = process.env.PUPPETEER_EXECUTABLE_PATH
const executablePath = candidatePath && existsSync(candidatePath)
  ? candidatePath
  : existsSync('C:/Users/tarun/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe')
    ? 'C:/Users/tarun/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe'
    : await chromium.executablePath()
const names = ['Cetirizine', 'Metformin', 'Vitamin D', 'Losartan', 'Aspirin', 'Atorvastatin', 'Omeprazole', 'Calcium']
const browser = await puppeteer.launch({
  executablePath,
  headless: true,
  args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'],
})

try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844, deviceScaleFactor: 2 } })
  const cdp = await page.createCDPSession()
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await page.evaluateOnNewDocument((medicationNames) => {
    const request = indexedDB.open('medreminder', 1)
    request.onupgradeneeded = () => {
      const db = request.result
      db.createObjectStore('meds', { keyPath: 'id' })
      db.createObjectStore('logs', { keyPath: 'id' }).createIndex('by-time', 'scheduledAt')
      db.createObjectStore('kv')
    }
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction(['meds', 'kv'], 'readwrite')
      const meds = tx.objectStore('meds')
      const today = new Date()
      const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
      medicationNames.forEach((name, index) => meds.put({ id: `perf-${index}`, name, times: ['08:00', '13:00', '20:00'], startDate: date, durationDays: 30, createdAt: Date.now() }))
      tx.objectStore('kv').put(true, 'setupDone')
      tx.objectStore('kv').put('light', 'theme')
      tx.oncomplete = () => db.close()
    }
  }, names)
  await page.evaluateOnNewDocument(() => {
    window.__perfLongTasks = []
    new PerformanceObserver((list) => window.__perfLongTasks.push(...list.getEntries().map((entry) => entry.duration))).observe({ type: 'longtask', buffered: true })
  })
  await page.goto(url, { waitUntil: 'networkidle0' })
  await page.waitForFunction(() => document.querySelectorAll('[data-medication-id], .medication-row, .medication-card').length > 0 || document.body.innerText.includes('Your medicines'), { timeout: 15000 }).catch(() => {})
  await new Promise((resolve) => setTimeout(resolve, 1200))
  const structure = await page.evaluate(() => ({
    glass: document.querySelectorAll('.glass-surface').length,
    filters: document.querySelectorAll('svg.glass-surface__filter, filter').length,
    backdrop: [...document.querySelectorAll('*')].filter((node) => getComputedStyle(node).backdropFilter !== 'none').length,
    dom: document.querySelectorAll('*').length,
    height: document.documentElement.scrollHeight,
  }))
  const frames = await page.evaluate(async () => {
    const times = []
    const end = performance.now() + 3000
    let previous
    await new Promise((resolve) => {
      const step = (time) => {
        if (previous !== undefined) times.push(time - previous)
        previous = time
        if (time < end) requestAnimationFrame(step)
        else resolve()
      }
      window.scrollTo(0, 0)
      requestAnimationFrame(step)
      let offset = 0
      const scroll = () => {
        offset = (offset + 8) % Math.max(1, document.documentElement.scrollHeight - innerHeight)
        window.scrollTo(0, offset)
        if (performance.now() < end) setTimeout(scroll, 16)
      }
      scroll()
    })
    times.sort((a, b) => a - b)
    return { avgFps: +(1000 / (times.reduce((sum, value) => sum + value, 0) / times.length)).toFixed(1), p95Ms: +(times[Math.floor(times.length * 0.95)] ?? 0).toFixed(2), over11: times.filter((value) => value > 11.1).length, frames: times.length }
  })
  const typing = await page.evaluate(async () => {
    const input = document.querySelector('input[name="name"], #medication-name, input[placeholder*="Medication"]')
    if (!input) return { found: false, scriptMs: null, longTasks: [] }
    const tasks = []
    const observer = new PerformanceObserver((list) => tasks.push(...list.getEntries().map((entry) => entry.duration)))
    observer.observe({ type: 'longtask' })
    const start = performance.now()
    input.focus()
    for (const char of 'Acetaminophen 500mg twice daily') {
      input.value += char
      input.dispatchEvent(new InputEvent('input', { bubbles: true, data: char, inputType: 'insertText' }))
    }
    const scriptMs = performance.now() - start
    await new Promise((resolve) => setTimeout(resolve, 200))
    observer.disconnect()
    return { found: true, scriptMs: +scriptMs.toFixed(2), longTasks: tasks }
  })
  const bundle = await page.evaluate(async () => {
    const scripts = [...document.scripts].map((script) => script.src).filter(Boolean)
    const sizes = await Promise.all(scripts.map(async (src) => (await fetch(src)).arrayBuffer().then((bytes) => new Response(bytes).arrayBuffer()).then((bytes) => ({ src, bytes: bytes.byteLength }))))
    return sizes.reduce((sum, item) => sum + item.bytes, 0)
  })
  console.log(JSON.stringify({ url, viewport: '390x844 DPR2 CPU4x', structure, scroll: frames, typing, jsBytes: bundle, longTasks: await page.evaluate(() => window.__perfLongTasks ?? []) }, null, 2))
} finally {
  await browser.close()
}
