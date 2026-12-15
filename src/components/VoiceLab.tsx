import { useEffect, useState } from 'react'
import { getKv, setKv } from '../db'
import { previewMedication, previewSpeech } from '../engine'
import { drugs } from '../lib/drugs'
import { availableVoices, getVoiceSource } from '../lib/voice'
import { PlainButton } from './Controls'
export function VoiceTestAction({
  label,
  accessibleLabel,
  onClick,
  disabled = false,
}: {
  label: string
  accessibleLabel: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <PlainButton
      className="text-button"
      type="button"
      onClick={onClick}
      aria-label={accessibleLabel}
      disabled={disabled}
    >
      {label}
    </PlainButton>
  )
}

export default function VoiceLab() {
  const [voices, setVoices] = useState(availableVoices)
  const [savedVoice, setSavedVoice] = useState('')
  const [speed, setSpeed] = useState(0.85)
  const [sample, setSample] = useState('Time to take your medication.')
  const [playing, setPlaying] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    let unsubscribe = () => {}
    const source = getVoiceSource()

    if (source) {
      const refreshVoices = () => setVoices(source.getVoices())
      refreshVoices()
      unsubscribe = source.subscribe(refreshVoices)
    }

    void Promise.all([getKv<string>('speechVoice'), getKv<number>('speechRate')])
      .then(([voice, rate]) => {
        if (!active) return
        setSavedVoice(typeof voice === 'string' ? voice : '')
        setSpeed(
          typeof rate === 'number' && Number.isFinite(rate)
            ? Math.min(1.2, Math.max(0.6, rate))
            : 0.85,
        )
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : 'Could not load saved voice settings.')
        }
      })

    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  async function saveVoice(value: string) {
    try {
      await setKv('speechVoice', value || null)
      setSavedVoice(value)
      setError('')
      setMessage(value ? 'Voice preference saved.' : 'Automatic voice selection enabled.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save the selected voice.')
    }
  }

  async function saveSpeed(value: number) {
    try {
      await setKv('speechRate', value)
      setSpeed(value)
      setError('')
      setMessage('Medicine name speed saved.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save the speech speed.')
    }
  }

  async function play(text: string, medicine?: { name: string; say: string }) {
    setPlaying(true)
    setError('')
    setMessage('Playing…')
    try {
      if (medicine) await previewMedication(medicine.name, medicine.say)
      else await previewSpeech(text)
      setMessage('Playback finished.')
    } catch (reason) {
      setMessage('')
      setError(reason instanceof Error ? reason.message : 'Could not play this speech sample.')
    } finally {
      setPlaying(false)
    }
  }

  async function copyEntry(medicine: { name: string; say: string }) {
    const escape = (value: string) => value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
    const entry = `{ name: '${escape(medicine.name)}', say: '${escape(medicine.say)}' }`
    try {
      if (!navigator.clipboard) throw new Error('Clipboard access is unavailable in this browser.')
      await navigator.clipboard.writeText(entry)
      setError('')
      setMessage(`Copied pronunciation entry for ${medicine.name}.`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not copy this pronunciation entry.')
    }
  }

  return (
    <section className="panel settings-section card voice-lab" aria-labelledby="voice-lab-heading">
      <div className="panel-heading">
        <h3 id="voice-lab-heading">Voice lab</h3>
        <p>Choose a browser voice, adjust its pace, and check medicine names.</p>
      </div>

      <div className="voice-settings">
        <label className="setting-field" htmlFor="speech-voice">
          <span>Speech voice</span>
          <select
            id="speech-voice"
            value={savedVoice}
            onChange={(event) => void saveVoice(event.target.value)}
          >
            <option value="">Automatic (recommended)</option>
            {voices.map((voice, index) => (
              <option key={`${voice.voiceURI}-${index}`} value={voice.voiceURI || voice.name}>
                {voice.name} ({voice.lang})
              </option>
            ))}
          </select>
        </label>

        <label className="voice-speed" htmlFor="voice-speed">
          <span className="field-label">Medicine name speed</span>
          <input
            id="voice-speed"
            type="range"
            min="0.6"
            max="1.2"
            step="0.05"
            value={speed}
            onChange={(event) => void saveSpeed(Number(event.target.value))}
          />
          <output htmlFor="voice-speed">{speed.toFixed(2)}×</output>
        </label>
      </div>

      <div className="voice-sample">
        <label className="field-label" htmlFor="voice-sample">Try any text</label>
        <div className="say-control">
          <input
            className="text-input"
            id="voice-sample"
            type="text"
            maxLength={240}
            value={sample}
            onChange={(event) => setSample(event.target.value)}
          />
          <PlainButton
            className="secondary-button hear-button"
            type="button"
            onClick={() => void play(sample)}
            disabled={playing || !sample.trim()}
          >
            Play
          </PlainButton>
        </div>
      </div>

      <div className="voice-test-heading">
        <h4>Medicine pronunciation checks</h4>
        <p>Each respelling is the fallback spoken by the alarm.</p>
      </div>
      <ol className="voice-test-list">
        {drugs.slice(0, 25).map((medicine) => (
          <li className="voice-test-row" key={medicine.name}>
            <div className="voice-test-name">
              <strong>{medicine.name}</strong>
              <span>{medicine.say}</span>
            </div>
            <div className="voice-test-actions">
              <VoiceTestAction
                label="Play"
                accessibleLabel={`Play ${medicine.name}`}
                onClick={() => void play('', medicine)}
                disabled={playing}
              />
              <VoiceTestAction
                label="Copy entry"
                accessibleLabel={`Copy entry for ${medicine.name}`}
                onClick={() => void copyEntry(medicine)}
              />
            </div>
          </li>
        ))}
      </ol>
      {message && <p className="voice-message" role="status">{message}</p>}
      {error && <p className="voice-message is-error" role="alert">{error}</p>}
    </section>
  )
}

