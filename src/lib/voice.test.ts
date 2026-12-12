import { afterEach, describe, expect, it, vi } from 'vitest'
import { pickVoice, type VoiceSource } from './voice'

function voice(
  name: string,
  lang: string,
  localService = true,
): SpeechSynthesisVoice {
  return { name, lang, localService, default: false, voiceURI: name }
}

class FakeVoiceSource implements VoiceSource {
  listeners = new Set<() => void>()
  voices: SpeechSynthesisVoice[]

  constructor(voices: SpeechSynthesisVoice[]) {
    this.voices = voices
  }

  getVoices() {
    return this.voices
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  load(voices: SpeechSynthesisVoice[]) {
    this.voices = voices
    this.listeners.forEach((listener) => listener())
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('pickVoice', () => {
  it('uses the saved voice before locale and quality preferences', async () => {
    const englishIndia = voice('Google en-IN', 'en-IN')
    const savedVoice = voice('Saved voice', 'en-US')

    await expect(
      pickVoice(savedVoice.voiceURI, true, new FakeVoiceSource([englishIndia, savedVoice])),
    ).resolves.toBe(savedVoice)
  })

  it('prefers en-IN, then en-GB, en-US and other English voices', async () => {
    const enUs = voice('US voice', 'en-US')
    const enGb = voice('UK voice', 'en-GB')
    const enIn = voice('India voice', 'en-IN')

    await expect(
      pickVoice(undefined, true, new FakeVoiceSource([enUs, enGb, enIn])),
    ).resolves.toBe(enIn)
  })

  it('prefers enhanced voice names within the same language', async () => {
    const standard = voice('English voice', 'en-IN')
    const neural = voice('Neural voice', 'en-IN')

    await expect(
      pickVoice(undefined, true, new FakeVoiceSource([standard, neural])),
    ).resolves.toBe(neural)
  })

  it('prefers a local voice when offline', async () => {
    const remote = voice('English cloud voice', 'en-IN', false)
    const local = voice('English local voice', 'en-IN', true)

    await expect(
      pickVoice(undefined, false, new FakeVoiceSource([remote, local])),
    ).resolves.toBe(local)
  })

  it('waits for voiceschanged before selecting a voice', async () => {
    const source = new FakeVoiceSource([])
    const selected = voice('India voice', 'en-IN')
    const result = pickVoice(undefined, true, source)

    source.load([selected])

    await expect(result).resolves.toBe(selected)
  })

  it('resolves safely when no voices are available', async () => {
    vi.useFakeTimers()
    const result = pickVoice(undefined, true, new FakeVoiceSource([]))

    await vi.advanceTimersByTimeAsync(1500)

    await expect(result).resolves.toBeUndefined()
  })
})
