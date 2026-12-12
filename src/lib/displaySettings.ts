import { getKv, setKv } from '../db'

export type TextSize = 'md' | 'lg' | 'xl' | 'xxl'
export type MotionSetting = 'normal' | 'reduced'
export type GlassSetting = 'standard' | 'simple'

export type DisplaySettings = {
  textSize: TextSize
  motion: MotionSetting
  glass: GlassSetting
}

export type DisplaySettingKey = keyof DisplaySettings
export type StorageMirror = Pick<Storage, 'getItem' | 'setItem'>
export type DisplayRoot = {
  dataset: {
    text?: string
    motion?: string
    glass?: string
  }
}

export const DEFAULT_DISPLAY_SETTINGS: DisplaySettings = {
  textSize: 'md',
  motion: 'normal',
  glass: 'standard',
}

const isTextSize = (value: unknown): value is TextSize =>
  value === 'md' || value === 'lg' || value === 'xl' || value === 'xxl'

const isMotionSetting = (value: unknown): value is MotionSetting =>
  value === 'normal' || value === 'reduced'

const isGlassSetting = (value: unknown): value is GlassSetting =>
  value === 'standard' || value === 'simple'

function getLocalStorage(): StorageMirror | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage
  } catch {
    return undefined
  }
}

export function applyDisplaySettings(settings: DisplaySettings, root: DisplayRoot) {
  root.dataset.text = settings.textSize
  if (settings.motion === 'reduced') root.dataset.motion = 'reduced'
  else delete root.dataset.motion
  if (settings.glass === 'simple') root.dataset.glass = 'simple'
  else delete root.dataset.glass
}

function applyDisplaySetting<K extends DisplaySettingKey>(
  key: K,
  value: DisplaySettings[K],
  root: DisplayRoot,
) {
  if (key === 'textSize') root.dataset.text = value
  if (key === 'motion') {
    if (value === 'reduced') root.dataset.motion = 'reduced'
    else delete root.dataset.motion
  }
  if (key === 'glass') {
    if (value === 'simple') root.dataset.glass = 'simple'
    else delete root.dataset.glass
  }
}

export async function loadDisplaySettings(
  storage?: StorageMirror,
  root?: DisplayRoot,
): Promise<{ settings: DisplaySettings; mirrorError?: string }> {
  const [savedTextSize, savedMotion, savedGlass] = await Promise.all([
    getKv<unknown>('textSize'),
    getKv<unknown>('motion'),
    getKv<unknown>('glass'),
  ])
  const mirror = storage ?? getLocalStorage()
  let mirrorError: string | undefined
  let localTextSize: string | null = null
  let localMotion: string | null = null
  let localGlass: string | null = null
  if (mirror) {
    try {
      localTextSize = mirror.getItem('textSize')
      localMotion = mirror.getItem('motion')
      localGlass = mirror.getItem('glass')
    } catch (reason) {
      mirrorError = reason instanceof Error ? reason.message : 'Local storage is unavailable.'
    }
  } else {
    mirrorError = 'Local storage is unavailable.'
  }

  const settings: DisplaySettings = {
    textSize: isTextSize(savedTextSize)
      ? savedTextSize
      : isTextSize(localTextSize)
        ? localTextSize
        : DEFAULT_DISPLAY_SETTINGS.textSize,
    motion: isMotionSetting(savedMotion)
      ? savedMotion
      : isMotionSetting(localMotion)
        ? localMotion
        : DEFAULT_DISPLAY_SETTINGS.motion,
    glass: isGlassSetting(savedGlass)
      ? savedGlass
      : isGlassSetting(localGlass)
        ? localGlass
        : DEFAULT_DISPLAY_SETTINGS.glass,
  }
  if (root) applyDisplaySettings(settings, root)
  return { settings, mirrorError }
}

export async function saveDisplaySetting<K extends DisplaySettingKey>(
  key: K,
  value: DisplaySettings[K],
  storage?: StorageMirror,
  root?: DisplayRoot,
): Promise<string | undefined> {
  await setKv(key, value)
  if (root) applyDisplaySetting(key, value, root)
  const mirror = storage ?? getLocalStorage()
  if (!mirror) {
    return 'Saved in MedReminder, but local storage is unavailable for the first-paint preference.'
  }
  try {
    mirror.setItem(key, value)
  } catch (reason) {
    return reason instanceof Error
      ? `Saved in MedReminder, but the local-storage mirror failed: ${reason.message}`
      : 'Saved in MedReminder, but the local-storage mirror failed.'
  }

  return undefined
}
