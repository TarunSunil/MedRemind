import { useEffect, useState } from 'react'
import { PlainButton, PlainSwitch } from './Controls'
import { DEFAULT_DISPLAY_SETTINGS, loadDisplaySettings, saveDisplaySetting, type DisplaySettingKey, type DisplaySettings, type TextSize } from '../lib/displaySettings'
import { selectTheme, setTheme, useStoreSelector } from '../store'
export default function DisplaySettingsSection() {
  const [settings, setSettings] = useState<DisplaySettings>(DEFAULT_DISPLAY_SETTINGS)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const theme = useStoreSelector(selectTheme)

  useEffect(() => {
    let active = true
    void loadDisplaySettings(undefined, document.documentElement)
      .then(({ settings: saved, mirrorError }) => {
        if (!active) return
        setSettings(saved)
        if (mirrorError) setError(`Could not read the display preference mirror: ${mirrorError}`)
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : 'Could not load display settings.')
        }
      })
    return () => {
      active = false
    }
  }, [])

  async function update<K extends DisplaySettingKey>(key: K, value: DisplaySettings[K]) {
    try {
      const mirrorError = await saveDisplaySetting(key, value, undefined, document.documentElement)
      setSettings((current) => ({ ...current, [key]: value }))
      setError(mirrorError ?? '')
      setMessage(mirrorError ? '' : 'Display preference saved.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save display settings.')
      setMessage('')
    }
  }

  const textSizes: Array<{ value: TextSize; label: string }> = [
    { value: 'lg', label: 'Large' },
    { value: 'xl', label: 'Larger' },
    { value: 'xxl', label: 'Largest' },
  ]

  return (
    <section className="panel settings-section card" aria-labelledby="display-heading">
      <div className="panel-heading">
        <h3 id="display-heading">Display</h3>
        <p>Make text and controls easier to see and use.</p>
      </div>

      <div className="text-size-setting">
        <p className="field-label" id="glass-quality-label">Glass quality</p>
        <div className="display-size-options" role="group" aria-labelledby="glass-quality-label">
          {([
            { value: 'light', label: 'Light (smoothest)' },
            { value: 'full', label: 'Full (refraction)' },
          ] as const).map(({ value, label }) => (
            <PlainButton
              className="display-choice"
              key={value}
              type="button"
              aria-pressed={settings.glassQuality === value}
              selected={settings.glassQuality === value}
              onClick={() => void update('glassQuality', value)}
            >
              {label}
            </PlainButton>
          ))}
        </div>
      </div>

      <div className="text-size-setting">
        <p className="field-label" id="text-size-label">Text size</p>
        <div className="display-size-options" role="group" aria-labelledby="text-size-label">
          {textSizes.map(({ value, label }) => (
            <PlainButton
              className="display-choice"
              key={value}
              type="button"
              aria-pressed={settings.textSize === value}
              selected={settings.textSize === value}
              onClick={() => void update('textSize', value)}
            >
              {label}
            </PlainButton>
          ))}
        </div>
      </div>

      <div className="text-size-setting">
        <p className="field-label" id="theme-label">Theme</p>
        <div className="display-size-options" role="group" aria-labelledby="theme-label">
          {(['system', 'light', 'dark'] as const).map((value) => (
            <PlainButton className="display-choice" key={value} type="button" aria-pressed={theme === value} selected={theme === value} onClick={() => {
              void setTheme(value).then(() => setError('')).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Could not save the theme.'))
            }}>{value[0].toUpperCase() + value.slice(1)}</PlainButton>
          ))}
        </div>
      </div>

      <PlainSwitch
        checked={settings.motion === 'reduced'}
        label="Calm motion"
        description="Reduce movement and stop the call-screen bell."
        onChange={(checked) => void update('motion', checked ? 'reduced' : 'normal')}
      />
      <PlainSwitch
        checked={settings.glass === 'simple'}
        label="Simple look"
        description="Use solid surfaces instead of transparency and blur."
        onChange={(checked) => void update('glass', checked ? 'simple' : 'standard')}
      />

      {message && <p className="settings-message" role="status">{message}</p>}
      {error && <p className="settings-message is-error" role="alert">{error}</p>}
    </section>
  )
}

