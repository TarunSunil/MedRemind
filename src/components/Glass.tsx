import { forwardRef, useSyncExternalStore, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react'
import GlassSurface from './GlassSurface/GlassSurface.jsx'

export type GlassLook = 'tinted' | 'clear'
export type GlassTone = 'bar' | 'sheet'

let preferenceObserver: MutationObserver | undefined
const preferenceListeners = new Set<() => void>()

function readGlassPreferences() {
  const root = document.documentElement
  const noTransparency = window.matchMedia('(prefers-reduced-transparency: reduce)').matches
  const highContrast = window.matchMedia('(prefers-contrast: more)').matches
  const look = root.dataset.lens === 'clear' ? 'clear' : 'tinted'
  const simple = root.dataset.glass === 'simple' || noTransparency || highContrast
  return `${look}:${simple ? 'simple' : 'standard'}`
}

function notifyGlassPreferenceChange() {
  for (const listener of preferenceListeners) listener()
}

function ensurePreferenceObserver() {
  if (preferenceObserver || typeof document === 'undefined') return
  preferenceObserver = new MutationObserver(notifyGlassPreferenceChange)
  preferenceObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-lens', 'data-glass'],
  })
  for (const query of ['(prefers-reduced-transparency: reduce)', '(prefers-contrast: more)']) {
    window.matchMedia(query).addEventListener('change', notifyGlassPreferenceChange)
  }
}

function subscribeGlassPreferences(listener: () => void) {
  preferenceListeners.add(listener)
  ensurePreferenceObserver()
  return () => preferenceListeners.delete(listener)
}

function getGlassPreferences() {
  return typeof document === 'undefined' ? 'tinted:standard' : readGlassPreferences()
}

const isChromium = (() => {
  if (typeof navigator === 'undefined' || typeof document === 'undefined') return false
  if (/Firefox\//.test(navigator.userAgent)) return false
  if (/AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg\//.test(navigator.userAgent)) return false
  const probe = document.createElement('div')
  probe.style.backdropFilter = 'url(#glass)'
  return probe.style.backdropFilter !== ''
})()

export function Glass({
  look,
  tone,
  simple,
  width = 'auto',
  height = 'var(--tap)',
  radius = 999,
  edge = 0.16,
  bend = -140,
  children,
  className = '',
  style,
}: {
  look?: GlassLook
  tone?: GlassTone
  simple?: boolean
  width?: number | string
  height?: number | string
  radius?: number
  edge?: number
  bend?: number
  children?: ReactNode
  className?: string
  style?: CSSProperties
}) {
  const preferences = useSyncExternalStore(
    subscribeGlassPreferences,
    getGlassPreferences,
    () => 'tinted:standard',
  )
  const [savedLook, savedMode] = preferences.split(':')
  const selectedLook = look ?? (savedLook as GlassLook)
  const useSimple = simple ?? savedMode === 'simple'
  const glass = selectedLook === 'clear'
    ? { backgroundOpacity: 0.1, displace: 0.3, saturation: 1.6, brightness: 50 }
    : { backgroundOpacity: 0.46, displace: 0.8, saturation: 1.45, brightness: 56 }
  const toneSettings = tone === 'bar'
    ? { backgroundOpacity: 0.6 }
    : tone === 'sheet'
      ? { backgroundOpacity: 0.86, displace: 1.2 }
      : {}

  return (
    <GlassSurface
      width={width}
      height={height}
      borderRadius={radius}
      borderWidth={edge}
      distortionScale={bend}
      blur={9}
      opacity={0.93}
      redOffset={0}
      greenOffset={8}
      blueOffset={16}
      refraction={isChromium && !useSimple}
      renderer="svg"
      className={className}
      style={style}
      {...glass}
      {...toneSettings}
    >
      {children}
    </GlassSurface>
  )
}

type GlassButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  primary?: boolean
  selected?: boolean
}

export const GlassButton = forwardRef<HTMLButtonElement, GlassButtonProps>(
  function GlassButton({ primary = false, selected = false, className = '', children, ...props }, ref) {
    return (
      <button
        ref={ref}
        className={`gbtn springy${primary ? ' gcta' : ''}${selected ? ' sel' : ''}${className ? ` ${className}` : ''}`}
        {...props}
      >
        <Glass width="100%" height="100%">
          {primary && <span className="gtint" aria-hidden="true" />}
          <span className="gbtn-label">{selected && <span aria-hidden="true">✓ </span>}{children}</span>
        </Glass>
      </button>
    )
  },
)
