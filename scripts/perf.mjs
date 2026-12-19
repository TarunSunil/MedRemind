import puppeteer from 'puppeteer-core'
import chromium from '@sparticuz/chromium'
import { existsSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const url = process.env.PERF_URL ?? 'http://127.0.0.1:4173'
const glassQuality = process.env.GLASS_QUALITY === 'full' ? 'full' : 'light'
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
  await cdp.send('Performance.enable')
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  const origin = new URL(url).origin
  if (['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) {
    await cdp.send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' })
  }
  await page.evaluateOnNewDocument((quality) => {
    document.documentElement.dataset.glassQuality = quality
    document.documentElement.dataset.glass = 'standard'
  }, glassQuality)
  await page.evaluateOnNewDocument(() => {
    window.__perfLongTasks = []
    new PerformanceObserver((list) => window.__perfLongTasks.push(...list.getEntries().map((entry) => entry.duration))).observe({ type: 'longtask', buffered: true })
  })
  await page.goto(url, { waitUntil: 'networkidle0' })
  await page.waitForFunction(async () => (await indexedDB.databases()).some((database) => database.name === 'medreminder'), { timeout: 10000 })
  await page.evaluate(async ({ medicationNames, quality }) => {
    const open = indexedDB.open('medreminder', 1)
    await new Promise((resolve, reject) => { open.onsuccess = resolve; open.onerror = reject })
    const db = open.result
    const tx = db.transaction(['meds', 'kv'], 'readwrite')
    const today = new Date()
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    medicationNames.forEach((name, index) => tx.objectStore('meds').put({ id: `perf-${index}`, name, times: ['08:00', '13:00', '20:00'], startDate: date, durationDays: 30, createdAt: Date.now() }))
    tx.objectStore('kv').put(true, 'setupDone')
    tx.objectStore('kv').put('light', 'theme')
    tx.objectStore('kv').put('standard', 'glass')
    tx.objectStore('kv').put(quality, 'glassQuality')
    localStorage.setItem('glassQuality', quality)
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = reject })
    db.close()
  }, { medicationNames: names, quality: glassQuality })
  await page.reload({ waitUntil: 'networkidle0' })
  await page.waitForFunction(() => document.querySelectorAll('[data-medication-id], .medication-row, .medication-card').length > 0 || document.body.innerText.includes('Your medicines'), { timeout: 15000 }).catch(() => {})
  if (glassQuality === 'full') await page.waitForSelector('.glass-surface', { timeout: 5000 }).catch(() => {})
  await new Promise((resolve) => setTimeout(resolve, 1200))
  const initialStructure = await page.evaluate(() => ({
    quality: document.documentElement.dataset.glassQuality,
    glassMode: document.documentElement.dataset.glass,
    tabs: Boolean(document.querySelector('.tabs-wrap')),
    setupVisible: document.body.innerText.includes('Allow notifications'),
    glass: document.querySelectorAll('.glass-surface').length,
    filters: document.querySelectorAll('svg.glass-surface__filter, filter').length,
    backdrop: [...document.querySelectorAll('*')].filter((node) => getComputedStyle(node).backdropFilter !== 'none').length,
    barFilter: getComputedStyle(document.querySelector('.bar-light') ?? document.querySelector('.tabs-wrap > *') ?? document.querySelector('.glass-surface') ?? document.body).backdropFilter,
    dom: document.querySelectorAll('*').length,
    height: document.documentElement.scrollHeight,
  }))
  const beforeScrollMetrics = await cdp.send('Performance.getMetrics')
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
      const pane = document.querySelector('.pane:not([inert])')
      pane?.scrollTo(0, 0)
      requestAnimationFrame(step)
      let offset = 0
      const scroll = () => {
        offset = (offset + 8) % Math.max(1, (pane?.scrollHeight ?? 1) - (pane?.clientHeight ?? 0))
        pane?.scrollTo(0, offset)
        if (performance.now() < end) setTimeout(scroll, 16)
      }
      scroll()
    })
    times.sort((a, b) => a - b)
    return { avgFps: +(1000 / (times.reduce((sum, value) => sum + value, 0) / times.length)).toFixed(1), p95Ms: +(times[Math.floor(times.length * 0.95)] ?? 0).toFixed(2), over11: times.filter((value) => value > 11.1).length, frames: times.length }
  })
  const afterScrollMetrics = await cdp.send('Performance.getMetrics')
  const metric = (snapshot, name) => snapshot.metrics.find((item) => item.name === name)?.value ?? 0
  const taskMsPerFrame = +(((metric(afterScrollMetrics, 'TaskDuration') - metric(beforeScrollMetrics, 'TaskDuration')) * 1000) / frames.frames).toFixed(2)
  const bundle = await page.evaluate(async () => {
    const scripts = performance.getEntriesByType('resource').map((entry) => entry.name).filter((name) => /\.js(?:\?|$)/.test(name))
    return await Promise.all([...new Set(scripts)].map(async (src) => ({ src, bytes: [...new Uint8Array(await (await fetch(src)).arrayBuffer())] })))
  })
  const appBundle = bundle.filter((file) => /\/assets\/index-[^/]+\.js(?:\?|$)/.test(file.src))
  const supportBundle = bundle.filter((file) => !appBundle.includes(file))
  const jsBytes = appBundle.reduce((sum, file) => sum + file.bytes.length, 0)
  const jsGzipBytes = appBundle.reduce((sum, file) => sum + gzipSync(Buffer.from(file.bytes)).length, 0)
  const auxiliaryJsGzipBytes = supportBundle.reduce((sum, file) => sum + gzipSync(Buffer.from(file.bytes)).length, 0)
  const addButton = await page.$('.hero-core .btn')
  if (addButton) await addButton.click()
  await page.waitForSelector('#medication-name', { timeout: 5000 }).catch(() => {})
  const typing = await page.evaluate(async () => {
    const input = document.querySelector('#medication-name')
    if (!input) return { found: false, scriptMs: null, longTasks: [] }
    const tasks = []
    const observer = new PerformanceObserver((list) => tasks.push(...list.getEntries().map((entry) => entry.duration)))
    observer.observe({ type: 'longtask' })
    const start = performance.now()
    input.focus()
    for (const char of 'Acetaminophen 500mg twice daily'.slice(0, 27)) {
      input.value += char
      input.dispatchEvent(new InputEvent('input', { bubbles: true, data: char, inputType: 'insertText' }))
    }
    const scriptMs = performance.now() - start
    await new Promise((resolve) => setTimeout(resolve, 200))
    observer.disconnect()
    return { found: true, scriptMs: +scriptMs.toFixed(2), longTasks: tasks }
  })
  const finalStructure = await page.evaluate(() => ({ quality: document.documentElement.dataset.glassQuality, glass: document.querySelectorAll('.glass-surface').length }))
  console.log(JSON.stringify({ url, quality: glassQuality, viewport: '390x844 DPR2 CPU4x', structure: initialStructure, afterScroll: finalStructure, scroll: { ...frames, taskMsPerFrame }, typing, jsBytes, jsGzipBytes, auxiliaryJsGzipBytes, jsFiles: bundle.map(({ src, bytes }) => ({ src, bytes: bytes.length })), longTasks: await page.evaluate(() => window.__perfLongTasks ?? []) }, null, 2))
} finally {
  await browser.close()
}
