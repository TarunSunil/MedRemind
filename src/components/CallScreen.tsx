import { useEffect, useRef } from 'react'
import { PlainButton } from './Controls'
import { skipDose, snoozeDose, takeDose } from '../engine'
import type { Ringing } from '../types'
export function BellIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M12 32.5c2.8-3 4-6.5 4-12.1 0-5.3 3.2-9.2 8-9.2s8 3.9 8 9.2c0 5.6 1.2 9.1 4 12.1H12Z"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M20.5 37c.7 1.5 1.9 2.3 3.5 2.3s2.8-.8 3.5-2.3" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  )
}


export default function CallScreen({ ringing }: { ringing: Ringing }) {
  const takenRef = useRef<HTMLButtonElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    takenRef.current?.focus()

    function trapFocus(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        void skipDose()
        return
      }
      if (event.key !== 'Tab') return
      const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('.call-overlay button:not([disabled])'))
      const first = buttons[0]
      const last = buttons[buttons.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }

    document.addEventListener('keydown', trapFocus)
    return () => {
      document.removeEventListener('keydown', trapFocus)
      document.body.style.overflow = previousOverflow
      previousFocus.current?.focus()
    }
  }, [])

  return (
    <div className="call-overlay" role="alertdialog" aria-modal="true" aria-labelledby="call-title" aria-describedby="call-subtitle">
      <div className="call-content pop-in">
        <div className="call-bell ring-wiggle">
          <div className="orb"><BellIcon /></div>
        </div>
        <p id="call-subtitle" className="call-kicker">Medication reminder</p>
        <h2 id="call-title">Time to take <span>{ringing.names}</span></h2>
        <div className="call-actions">
          <PlainButton ref={takenRef} className="call-taken" type="button" primary onClick={() => void takeDose()}>
            Taken
          </PlainButton>
          <PlainButton className="call-snooze" type="button" onClick={() => void snoozeDose()}>
            Snooze 10 min
          </PlainButton>
          <PlainButton className="call-skip" type="button" onClick={() => void skipDose()}>
            Skip this dose
          </PlainButton>
        </div>
      </div>
    </div>
  )
}

