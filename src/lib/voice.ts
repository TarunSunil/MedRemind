export interface VoiceSource {
  getVoices(): SpeechSynthesisVoice[]
  subscribe(listener: () => void): () => void
}

export function getVoiceSource(): VoiceSource | undefined {
  if (typeof window === 'undefined' || !window.speechSynthesis) return undefined

  const synthesis = window.speechSynthesis
  return {
    getVoices: () => synthesis.getVoices(),
    subscribe: (listener) => {
      synthesis.addEventListener('voiceschanged', listener)
      return () => synthesis.removeEventListener('voiceschanged', listener)
    },
  }
}

export function availableVoices(): SpeechSynthesisVoice[] {
  return getVoiceSource()?.getVoices() ?? []
}

function languageRank(language: string): number {
  const normalized = language.toLowerCase()
  if (normalized === 'en-in' || normalized.startsWith('en-in-')) return 0
  if (normalized === 'en-gb' || normalized.startsWith('en-gb-')) return 1
  if (normalized === 'en-us' || normalized.startsWith('en-us-')) return 2
  if (normalized.startsWith('en-')) return 3
  return 4
}

function rankVoices(
  voices: SpeechSynthesisVoice[],
  savedChoice: string | undefined,
  online: boolean,
): SpeechSynthesisVoice | undefined {
  return voices
    .map((voice, index) => ({ voice, index }))
    .sort((left, right) => {
      const savedRank = (voice: SpeechSynthesisVoice) =>
        savedChoice &&
        (voice.voiceURI === savedChoice || voice.name === savedChoice)
          ? 0
          : 1
      const leftSaved = savedRank(left.voice)
      const rightSaved = savedRank(right.voice)
      if (leftSaved !== rightSaved) return leftSaved - rightSaved

      const localeDifference =
        languageRank(left.voice.lang) - languageRank(right.voice.lang)
      if (localeDifference !== 0) return localeDifference

      const preferredName = (voice: SpeechSynthesisVoice) =>
        /\b(natural|neural|online|google)\b/i.test(voice.name) ? 0 : 1
      const nameDifference =
        preferredName(left.voice) - preferredName(right.voice)
      if (nameDifference !== 0) return nameDifference

      if (!online && left.voice.localService !== right.voice.localService) {
        return left.voice.localService ? -1 : 1
      }

      return left.index - right.index
    })[0]?.voice
}

export async function pickVoice(
  savedChoice?: string,
  online?: boolean,
  source: VoiceSource | undefined = getVoiceSource(),
): Promise<SpeechSynthesisVoice | undefined> {
  if (!source) return undefined

  const isOnline =
    online ?? (typeof navigator === 'undefined' ? true : navigator.onLine)
  const initialVoices = source.getVoices()
  if (initialVoices.length > 0) {
    return rankVoices(initialVoices, savedChoice, isOnline)
  }

  return new Promise((resolve) => {
    let settled = false
    let timeout: ReturnType<typeof setTimeout> | undefined
    let unsubscribe = () => {}

    const finish = (waitForVoices: boolean) => {
      const voices = source.getVoices()
      if (settled || (waitForVoices && voices.length === 0)) return

      settled = true
      if (timeout) clearTimeout(timeout)
      unsubscribe()
      resolve(rankVoices(voices, savedChoice, isOnline))
    }

    unsubscribe = source.subscribe(() => finish(true))
    timeout = setTimeout(() => finish(false), 1500)
    finish(true)
  })
}
