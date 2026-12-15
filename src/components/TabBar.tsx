import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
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
  const [indicator, setIndicator] = useState({ left: 0, width: 0 })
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
        setIndicator({ left: selectedBounds.left - navBounds.left, width: selectedBounds.width })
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

  const tabs: Array<{ id: Tab; label: string; icon: string }> = [
    { id: 'medications', label: 'Medications', icon: 'M12 3v18M3 12h18' },
    { id: 'history', label: 'History', icon: 'M3 12a9 9 0 1 0 2.64-6.36M3 4v5h5m4-1v5l3 2' },
    { id: 'settings', label: 'Settings', icon: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm0-6v2m0 15v2m9-9h-2M5 12H3m15.36-6.36-1.42 1.42M7.06 16.94l-1.42 1.42m12.72 0-1.42-1.42M7.06 7.06 5.64 5.64' },
  ]
  return (
    <nav ref={navRef} className="primary-nav-content tabs" aria-label="Main navigation">
      <span className="nav-indicator tab-ind" aria-hidden="true" style={{ width: indicator.width, transform: `translateX(${indicator.left}px)` }} />
      {tabs.map((tab) => (
        <button className={`nav-tab springy${active === tab.id ? ' is-active' : ''}`} key={tab.id} type="button" aria-current={active === tab.id ? 'page' : undefined} onClick={() => onChange(tab.id)}>
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d={tab.icon} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span className="nav-tab-label"><span className="nav-label-long">{tab.label}</span><span className="nav-label-short">{tab.id === 'medications' ? 'Meds' : tab.label}</span></span>
          <span className="nav-check" aria-hidden="true">{active === tab.id ? '✓' : ''}</span>
        </button>
      ))}
    </nav>
  )
}

export default function TabBar({ active, onChange }: { active: Tab; onChange: (tab: Tab) => void }) {
  const qualityState = useSyncExternalStore(subscribeQuality, getQuality, () => 'light:false')
  const [quality, simple] = qualityState.split(':')
  const wantsFull = CHROMIUM && quality === 'full' && simple !== 'true'
  const [idleReady, setIdleReady] = useState(false)
  useEffect(() => {
    setIdleReady(false)
    if (!wantsFull) return
    let idleId = 0
    let timeoutId = 0
    const requestIdle = (window as Window & { requestIdleCallback?: (callback: IdleRequestCallback, options?: IdleRequestOptions) => number }).requestIdleCallback
    if (typeof requestIdle === 'function') idleId = requestIdle(() => setIdleReady(true), { timeout: 1200 })
    else timeoutId = window.setTimeout(() => setIdleReady(true), 1)
    return () => {
      if (idleId && 'cancelIdleCallback' in window) window.cancelIdleCallback(idleId)
      if (timeoutId) window.clearTimeout(timeoutId)
    }
  }, [wantsFull])

  const tabs = <Tabs active={active} onChange={onChange} />
  const bar = wantsFull && idleReady ? (
    <Suspense fallback={<div className="bar-light">{tabs}</div>}>
      <FullGlassSurface width="100%" height="5rem" borderRadius={999} borderWidth={0.08} distortionScale={-70} blur={10} opacity={0.95} displace={0.8} saturation={1.25} brightness={56} backgroundOpacity={0.72} greenOffset={2} blueOffset={4} refraction renderer="svg">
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
