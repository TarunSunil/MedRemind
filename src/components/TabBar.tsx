import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { scheduleIdleTask } from '../lib/idle'
import { saveDisplaySetting } from '../lib/displaySettings'
import { ClockCounterClockwise } from '@phosphor-icons/react/dist/csr/ClockCounterClockwise'
import { Gear } from '@phosphor-icons/react/dist/csr/Gear'
import { Pill } from '@phosphor-icons/react/dist/csr/Pill'
import type { Tab } from '../types'

const FullGlassSurface = lazy(() => import('./GlassSurface/GlassSurface.jsx'))
const CHROMIUM = (() => {
  if (/Firefox\//.test(navigator.userAgent)) return false
  if (/AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg\//.test(navigator.userAgent)) return false
  const probe = document.createElement('div')
  probe.style.backdropFilter = 'url(#glass-filter)'
  return probe.style.backdropFilter !== ''
})()

const readQuality = () => `${document.documentElement.dataset.glassQuality === 'full' ? 'full' : 'light'}:${document.documentElement.dataset.glass === 'simple'}`
let qualitySnapshot = typeof document === 'undefined' ? 'light:false' : readQuality()

const subscribeQuality = (listener: () => void) => {
  const observer = new MutationObserver(() => {
    const next = readQuality()
    if (next === qualitySnapshot) return
    qualitySnapshot = next
    listener()
  })
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-glass-quality', 'data-glass'],
  })
  return () => observer.disconnect()
}
const getQuality = () => qualitySnapshot

function Tabs({ active, onChange }: { active: Tab; onChange: (tab: Tab) => void }) {
  const navRef = useRef<HTMLElement | null>(null)
  const [indicator, setIndicator] = useState({ left: 0 })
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
        setIndicator({ left: selectedBounds.left - navBounds.left })
      })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(nav)
    window.addEventListener('resize', measure, { passive: true })
    const textObserver = new MutationObserver(measure)
    textObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-text'] })
    measure()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      textObserver.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [active])

  const tabs = [
    { id: 'medications' as const, label: 'Medications', Icon: Pill },
    { id: 'history' as const, label: 'History', Icon: ClockCounterClockwise },
    { id: 'settings' as const, label: 'Settings', Icon: Gear },
  ]
  return (
    <nav ref={navRef} className="primary-nav-content tabs" aria-label="Main navigation">
      <span className="nav-indicator tab-ind" aria-hidden="true" style={{ transform: `translateX(${indicator.left}px)` }} />
      {tabs.map((tab) => (
        <button className={`nav-tab springy${active === tab.id ? ' is-active' : ''}`} key={tab.id} type="button" aria-label={tab.id === 'medications' ? 'Meds (Medications)' : undefined} aria-current={active === tab.id ? 'page' : undefined} onClick={() => onChange(tab.id)}>
          <tab.Icon aria-hidden="true" weight="light" />
          <span className="tab-label">{tab.id === 'medications' ? 'Meds' : tab.label}</span>
        </button>
      ))}
    </nav>
  )
}

export default function TabBar({ active, onChange }: { active: Tab; onChange: (tab: Tab) => void }) {
  const qualityState = useSyncExternalStore(subscribeQuality, getQuality, () => 'light:false')
  const [quality, simple] = qualityState.split(':')
  const wantsFull = CHROMIUM && quality === 'full' && simple !== 'true'
  const [idleQuality, setIdleQuality] = useState('')
  const idleReady = wantsFull && idleQuality === qualityState
  useEffect(() => {
    if (!wantsFull) return
    return scheduleIdleTask(() => setIdleQuality(qualityState), 1_200)
  }, [wantsFull, qualityState])

  useEffect(() => {
    if (!wantsFull) return
    const calibration = document.createElement('span')
    calibration.className = 'governor-calibration'
    calibration.setAttribute('aria-hidden', 'true')
    document.body.append(calibration)
    let active = true
    let calibrationFrame = 0
    let monitorFrame = 0
    let refreshInterval: number | undefined
    let previous: number | undefined
    let lastScroll = 0
    let downgraded = false
    const recent: boolean[] = []
    const idleCancel = scheduleIdleTask(() => {
      const samples: number[] = []
      let last: number | undefined
      const sample = (time: number) => {
        if (!active) return
        if (last !== undefined) samples.push(time - last)
        last = time
        if (samples.length < 30) calibrationFrame = requestAnimationFrame(sample)
        else {
          const ordered = [...samples].sort((a, b) => a - b)
          refreshInterval = ordered[Math.floor(ordered.length / 2)]
        }
      }
      calibrationFrame = requestAnimationFrame(sample)
    }, 1_500)
    const monitor = (time: number) => {
      if (!active || downgraded || refreshInterval === undefined) { monitorFrame = 0; return }
      if (previous !== undefined) {
        recent.push(time - previous > refreshInterval * 1.5)
        if (recent.length > 30) recent.shift()
        if (recent.filter(Boolean).length >= 8) {
          downgraded = true
          void saveDisplaySetting('glassQuality', 'light', undefined, document.documentElement)
          return
        }
      }
      previous = time
      if (performance.now() - lastScroll < 250) monitorFrame = requestAnimationFrame(monitor)
      else { previous = undefined; recent.length = 0; monitorFrame = 0 }
    }
    const onScroll = () => {
      lastScroll = performance.now()
      if (!monitorFrame && refreshInterval !== undefined) monitorFrame = requestAnimationFrame(monitor)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      active = false
      idleCancel()
      cancelAnimationFrame(calibrationFrame)
      cancelAnimationFrame(monitorFrame)
      window.removeEventListener('scroll', onScroll)
      calibration.remove()
    }
  }, [wantsFull, qualityState])

  const tabs = <Tabs active={active} onChange={onChange} />
  const bar = wantsFull && idleReady ? (
    <Suspense fallback={<div className="bar-light">{tabs}</div>}>
      <FullGlassSurface width="100%" height="5rem" borderRadius={999} borderWidth={0.08} distortionScale={-70} blur={10} opacity={0.95} displace={0.8} saturation={1.25} brightness={56} backgroundOpacity={0.72} greenOffset={2} blueOffset={4} refraction>
        {tabs}
      </FullGlassSurface>
    </Suspense>
  ) : <div className="bar-light">{tabs}</div>

  return createPortal(
    <>
      <div className="edge-fade" aria-hidden="true" />
      <div className="tabs-wrap">{bar}</div>
    </>,
    document.body,
  )
}
