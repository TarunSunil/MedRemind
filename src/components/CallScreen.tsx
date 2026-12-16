import { useEffect, useRef } from 'react'
import { PlainButton } from './Controls'
import { skipDose, snoozeDose, takeDose } from '../engine'
import type { Ringing } from '../types'
import { Check } from '@phosphor-icons/react/dist/csr/Check'
import { Clock } from '@phosphor-icons/react/dist/csr/Clock'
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
      <div className="call-content">
        <div>
          <p id="call-subtitle" className="call-kicker">Medication reminder</p>
          <time className="call-time num">{new Date(ringing.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</time>
          <h2 id="call-title">Time to take {ringing.names}</h2>
        </div>
        <div className="call-actions">
          <PlainButton ref={takenRef} className="call-taken" type="button" primary onClick={() => void takeDose()}>
            <Check size={28} weight="light" /> Taken
          </PlainButton>
          <PlainButton className="call-snooze" type="button" onClick={() => void snoozeDose()}><Clock size={24} />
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

