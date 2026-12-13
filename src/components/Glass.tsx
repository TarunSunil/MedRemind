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
  edge = 0.07,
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
    ? { backgroundOpacity: 0.97 }
    : tone === 'sheet'
      ? { backgroundOpacity: 0.98, displace: 0.45 }
      : {}

  return (
    <GlassSurface
      width={width}
      height={height}
      borderRadius={radius}
      borderWidth={edge}
      distortionScale={bend}
      blur={9}
      opacity={tone === 'bar' || tone === 'sheet' ? 1 : 0.93}
      redOffset={0}
      greenOffset={6}
      blueOffset={12}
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
  surface?: boolean
}

export const GlassButton = forwardRef<HTMLButtonElement, GlassButtonProps>(
  function GlassButton({ primary = false, selected = false, surface = true, className = '', children, ...props }, ref) {
    return (
      <button
        ref={ref}
        className={`gbtn springy${primary ? ' gcta' : ''}${selected ? ' sel' : ''}${className ? ` ${className}` : ''}`}
        {...props}
      >
        {surface ? (
          <Glass width="100%" height="100%">
            {(primary || selected) && <span className="gtint" aria-hidden="true" />}
            <span className="gbtn-label">{selected && <span aria-hidden="true">✓ </span>}{children}</span>
          </Glass>
        ) : (
          <span className="gbtn-label">{selected && <span aria-hidden="true">✓ </span>}{children}</span>
        )}
      </button>
    )
  },
)

export function GlassSwitch({
  checked,
  label,
  description,
  onChange,
}: {
  checked: boolean
  label: string
  description?: string
  onChange: (checked: boolean) => void
}) {
  return (
    <div className="display-toggle">
      <span className="display-toggle-copy">
        <strong>{label}</strong>
        {description && <span>{description}</span>}
      </span>
      <button
        className="glass-switch springy"
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
      >
        <span className="glass-switch-track" aria-hidden="true" />
        <span className="glass-switch-knob" aria-hidden="true">
          <Glass width="3rem" height="3rem" edge={0.07} bend={-90} />
        </span>
        <span className="glass-switch-state">{checked ? 'On' : 'Off'}</span>
      </button>
    </div>
  )
}
