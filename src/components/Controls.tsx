import { forwardRef, type ButtonHTMLAttributes } from 'react'

type ActionButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  primary?: boolean
  selected?: boolean
}

export const PlainButton = forwardRef<HTMLButtonElement, ActionButtonProps>(
  function PlainButton({ primary = false, selected = false, className = '', children, ...props }, ref) {
    return (
      <button
        ref={ref}
        className={`gbtn springy${primary ? ' gcta' : ''}${selected ? ' sel' : ''}${className ? ` ${className}` : ''}`}
        aria-pressed={props['aria-pressed'] ?? (selected ? true : undefined)}
        {...props}
      >
        <span className="gbtn-label">{selected && <span aria-hidden="true">✓ </span>}{children}</span>
      </button>
    )
  },
)

export function PlainSwitch({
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
        <span className="glass-switch-knob" aria-hidden="true" />
        <span className="glass-switch-state">{checked ? 'On' : 'Off'}</span>
      </button>
    </div>
  )
}
