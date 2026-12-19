import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { progressFor, settledIndex, TAB_ORDER, tabIndex } from '../lib/pager'
import type { Tab } from '../types'

type PagerProps = {
  active: Tab
  onSettle: (tab: Tab) => void
  onFirstTouch?: () => void
  panes: Record<Tab, ReactNode>
}

const prefersCalm = () =>
  document.documentElement.dataset.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Native horizontal scroll-snap pager. The browser tracks the finger on the compositor thread, so a swipe costs no
 * JavaScript per frame. We only write one CSS variable (the indicator position) and one attribute (label emphasis).
 * React state changes once, when the swipe settles.
 */
export default function Pager({ active, onSettle, onFirstTouch, panes }: PagerProps) {
  const pager = useRef<HTMLDivElement | null>(null)
  const paneRefs = useRef<(HTMLElement | null)[]>([])
  const activeRef = useRef(active)
  const onSettleRef = useRef(onSettle)
  const onTouchRef = useRef(onFirstTouch)
  useLayoutEffect(() => {
    activeRef.current = active
    onSettleRef.current = onSettle
    onTouchRef.current = onFirstTouch
  })

  const apply = useCallback((progress: number) => {
    const root = document.documentElement
    root.style.setProperty('--pager', progress.toFixed(3))
    const near = String(settledIndex(progress))
    if (root.dataset.pane !== near) root.dataset.pane = near
  }, [])

  useLayoutEffect(() => {
    const el = pager.current
    if (!el) return
    el.scrollLeft = tabIndex(activeRef.current) * el.clientWidth
    apply(tabIndex(activeRef.current))
  }, [apply])

  useEffect(() => {
    const el = pager.current
    if (!el) return
    let frame = 0
    let timer = 0
    const settle = () => {
      window.clearTimeout(timer)
      const next = TAB_ORDER[settledIndex(progressFor(el.scrollLeft, el.clientWidth))]
      if (next !== activeRef.current) onSettleRef.current(next)
    }
    const onScroll = () => {
      if (!frame) {
        frame = requestAnimationFrame(() => {
          frame = 0
          apply(progressFor(el.scrollLeft, el.clientWidth))
        })
      }
      window.clearTimeout(timer)
      timer = window.setTimeout(settle, 140) // fallback where scrollend is missing
    }
    const keepAligned = () => { el.scrollLeft = tabIndex(activeRef.current) * el.clientWidth }
    const onTouch = () => onTouchRef.current?.()
    el.addEventListener('scroll', onScroll, { passive: true })
    el.addEventListener('scrollend', settle)
    el.addEventListener('touchstart', onTouch, { passive: true, once: true })
    window.addEventListener('resize', keepAligned, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
      el.removeEventListener('scroll', onScroll)
      el.removeEventListener('scrollend', settle)
      el.removeEventListener('touchstart', onTouch)
      window.removeEventListener('resize', keepAligned)
    }
  }, [apply])

  // Tab tapped (or restored): glide to that page unless the swipe already got us there.
  useEffect(() => {
    const el = pager.current
    if (!el) return
    const left = tabIndex(active) * el.clientWidth
    if (Math.abs(el.scrollLeft - left) > 1) el.scrollTo({ left, behavior: prefersCalm() ? 'auto' : 'smooth' })
    paneRefs.current.forEach((pane, index) => {
      if (pane) pane.inert = TAB_ORDER[index] !== active
    })
  }, [active])

  return (
    <div className="pager" ref={pager}>
      {TAB_ORDER.map((tab, index) => (
        <section
          key={tab}
          className="pane"
          data-tab={tab}
          ref={(node) => { paneRefs.current[index] = node }}
          aria-hidden={tab === active ? undefined : true}
        >
          <div className="pane-inner">{panes[tab]}</div>
        </section>
      ))}
    </div>
  )
}
