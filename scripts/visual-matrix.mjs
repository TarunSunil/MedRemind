import puppeteer from 'puppeteer-core'
import chromium from '@sparticuz/chromium'
import { existsSync, mkdirSync } from 'node:fs'

const origin = process.env.PERF_URL ?? 'http://127.0.0.1:5173'
const localChromium = process.env.PUPPETEER_EXECUTABLE_PATH && existsSync(process.env.PUPPETEER_EXECUTABLE_PATH)
  ? process.env.PUPPETEER_EXECUTABLE_PATH
  : 'C:/Users/tarun/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe'
const browser = await puppeteer.launch({ executablePath: existsSync(localChromium) ? localChromium : await chromium.executablePath(), headless: true, args: [...chromium.args, '--no-sandbox'] })
mkdirSync('output/playwright', { recursive: true })
const names = ['Cetirizine', 'Metformin', 'Vitamin D', 'Losartan', 'Aspirin', 'Atorvastatin', 'Omeprazole', 'Calcium']

try {
  const page = await browser.newPage()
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
      const tx = db.transaction(['meds', 'logs', 'kv'], 'readwrite')
      const today = new Date()
      const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
      const meds = tx.objectStore('meds')
      medicationNames.forEach((name, i) => meds.put({ id: `matrix-${i}`, name, times: [i === 0 ? '04:00' : '08:00', '13:00', '20:00'], startDate: date, durationDays: 30, createdAt: Date.now() }))
      tx.objectStore('logs').put({ id: 'matrix-log', medId: 'matrix-0', medName: medicationNames[0], scheduledAt: new Date(today.getFullYear(), today.getMonth(), today.getDate(), 4).getTime(), status: 'TAKEN', loggedAt: Date.now() })
      const kv = tx.objectStore('kv')
      kv.put(true, 'setupDone')
      kv.put('light', 'theme')
      kv.put('lg', 'textSize')
      kv.put('normal', 'motion')
      kv.put('standard', 'glass')
      kv.put('light', 'glassQuality')
      tx.oncomplete = () => db.close()
    }
  }, names)
  await page.goto(origin, { waitUntil: 'networkidle0' })
  await page.waitForSelector('.hero-shell', { timeout: 15000 })
  await new Promise((resolve) => setTimeout(resolve, 1400))
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
  const checkAxe = async (label, target = page) => {
    const violations = await target.evaluate(async () => {
      const { violations: findings } = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
      return findings.map(({ id, impact, nodes }) => ({ id, impact, count: nodes.length, examples: nodes.slice(0, 2).map((node) => { const element = document.querySelector(node.target[0]); return { target: node.target, html: node.html, summary: node.failureSummary, checks: node.any.map((check) => check.data), color: element && getComputedStyle(element).color, background: element && getComputedStyle(element).backgroundColor, theme: document.documentElement.dataset.theme } }) }))
    })
    console.log(JSON.stringify({ axe: label, violations }))
  }
  await checkAxe('medications light')
  const dimensions = [[320, 640], [390, 844], [768, 1024], [1280, 800]]
  for (const [width, height] of dimensions) {
    await page.setViewport({ width, height, deviceScaleFactor: 1 })
    await new Promise((resolve) => setTimeout(resolve, 150))
    await page.screenshot({ path: `output/playwright/medications-${width}x${height}.png`, fullPage: true })
    const overflow = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, offenders: [...document.querySelectorAll('body *')].filter((node) => { const rect = node.getBoundingClientRect(); return rect.width > 0 && (rect.left < -1 || rect.right > innerWidth + 1) }).map((node) => `${node.tagName}.${node.className}` ).slice(0, 8) }))
    console.log(JSON.stringify({ screen: `${width}x${height}`, overflow }))
  }
  await page.setViewport({ width: 390, height: 844 })
  await page.evaluate(() => [...document.querySelectorAll('.tabs button')].find((button) => button.textContent.trim() === 'History')?.click())
  await page.waitForSelector('.history-page')
  await checkAxe('history light')
  await page.screenshot({ path: 'output/playwright/history-light-390.png', fullPage: true })
  await page.evaluate(() => [...document.querySelectorAll('.tabs button')].find((button) => button.textContent.trim() === 'Settings')?.click())
  await page.waitForSelector('#display-heading')
  await checkAxe('settings light')
  await page.screenshot({ path: 'output/playwright/settings-light-390.png', fullPage: true })
  await page.evaluate(() => [...document.querySelectorAll('.display-choice')].find((button) => button.textContent.trim() === 'Large')?.click())
  await new Promise((resolve) => setTimeout(resolve, 150))
  await checkAxe('settings light large')
  await page.screenshot({ path: 'output/playwright/settings-light-large-390.png', fullPage: true })
  await page.evaluate(() => [...document.querySelectorAll('.display-choice')].find((button) => button.textContent.trim() === 'Dark')?.click())
  await new Promise((resolve) => setTimeout(resolve, 150))
  await page.screenshot({ path: 'output/playwright/settings-dark-390.png', fullPage: true })
  await page.evaluate(() => [...document.querySelectorAll('.display-choice')].find((button) => button.textContent.trim() === 'Largest')?.click())
  await new Promise((resolve) => setTimeout(resolve, 150))
  await page.screenshot({ path: 'output/playwright/settings-dark-largest-390.png', fullPage: true })
  await checkAxe('settings dark largest')
  await page.evaluate(() => [...document.querySelectorAll('.tabs button')].find((button) => button.textContent.trim() === 'History')?.click())
  await page.waitForSelector('.history-page')
  await checkAxe('history dark largest')
  await page.screenshot({ path: 'output/playwright/history-dark-largest-390.png', fullPage: true })
  await page.evaluate(() => [...document.querySelectorAll('.tabs button')].find((button) => button.textContent.trim() === 'Meds')?.click())
  await page.waitForSelector('.hero-shell')
  await checkAxe('medications dark largest')
  await page.screenshot({ path: 'output/playwright/medications-dark-largest-390.png', fullPage: true })
  await page.click('.hero-core .btn')
  await page.waitForSelector('#medication-name')
  await checkAxe('add sheet dark largest')
  await page.screenshot({ path: 'output/playwright/add-sheet-dark-largest-390.png' })
  await page.click('.sheet-close')
  await page.waitForSelector('.sheet', { hidden: true }).catch(() => {})
  await page.click('.row.med')
  await page.waitForSelector('.sheet[role="dialog"]')
  await checkAxe('medicine sheet dark largest')
  await page.screenshot({ path: 'output/playwright/medicine-sheet-dark-largest-390.png' })

  const compat = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await compat.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:131.0) Gecko/20100101 Firefox/131.0')
  await compat.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }, { name: 'prefers-contrast', value: 'more' }])
  await compat.evaluateOnNewDocument(() => { localStorage.setItem('glassQuality', 'full'); localStorage.setItem('theme', 'light') })
  await compat.goto(origin, { waitUntil: 'networkidle0' })
  await compat.waitForSelector('.bar-light')
  const fallback = await compat.evaluate(() => ({ glass: document.querySelectorAll('.glass-surface').length, bar: getComputedStyle(document.querySelector('.bar-light')).backdropFilter, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, contrastMore: matchMedia('(prefers-contrast: more)').matches }))
  await compat.screenshot({ path: 'output/playwright/firefox-fallback-reduced-motion-contrast.png' })
  console.log(JSON.stringify({ compatibility: 'Firefox UA with Full preference', fallback }))

  const reminderPage = await browser.newPage()
  await reminderPage.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 })
  await reminderPage.evaluateOnNewDocument(() => {
    const request = indexedDB.open('medreminder', 1)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('kv', 'readwrite')
      const at = Date.now() - 5000
      tx.objectStore('kv').put({ ids: ['matrix-0'], names: 'Cetirizine', at, attempt: 0, startedAt: Date.now() }, 'ringing')
      tx.oncomplete = () => db.close()
    }
  })
  await reminderPage.goto(origin, { waitUntil: 'networkidle0' })
  await reminderPage.waitForSelector('.call-overlay', { timeout: 10000 })
  await reminderPage.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
  await checkAxe('reminder', reminderPage)
  await reminderPage.screenshot({ path: 'output/playwright/reminder-390.png' })
  console.log('Saved 16 visual review screenshots under output/playwright/.')
} finally {
  await browser.close()
}
