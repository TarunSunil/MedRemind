import { getKv, setKv } from '../db'

export type TextSize = 'lg' | 'xl' | 'xxl'
export type MotionSetting = 'normal' | 'reduced'
export type GlassSetting = 'standard' | 'simple'
export type LensSetting = 'tinted' | 'clear'
export type GlassQuality = 'light' | 'full'

export type DisplaySettings = {
  textSize: TextSize
  motion: MotionSetting
  glass: GlassSetting
  lens: LensSetting
  glassQuality: GlassQuality
}

export type DisplaySettingKey = keyof DisplaySettings
export type StorageMirror = Pick<Storage, 'getItem' | 'setItem'>
export type DisplayRoot = {
  dataset: {
    text?: string
    motion?: string
    glass?: string
    lens?: string
  glassQuality?: string
  }
}

export const DEFAULT_DISPLAY_SETTINGS: DisplaySettings = {
  textSize: 'lg',
  motion: 'normal',
  glass: 'standard',
  lens: 'tinted',
  glassQuality: 'light',
}

const isTextSize = (value: unknown): value is TextSize =>
  value === 'lg' || value === 'xl' || value === 'xxl'

const isMotionSetting = (value: unknown): value is MotionSetting =>
  value === 'normal' || value === 'reduced'

const isGlassSetting = (value: unknown): value is GlassSetting =>
  value === 'standard' || value === 'simple'

const isLensSetting = (value: unknown): value is LensSetting =>
  value === 'tinted' || value === 'clear'
const isGlassQuality = (value: unknown): value is GlassQuality => value === 'light' || value === 'full'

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
  if (settings.lens === 'clear') root.dataset.lens = 'clear'
  else delete root.dataset.lens
  root.dataset.glassQuality = settings.glassQuality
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
  if (key === 'lens') {
    if (value === 'clear') root.dataset.lens = 'clear'
    else delete root.dataset.lens
  }
  if (key === 'glassQuality') root.dataset.glassQuality = value
}

export async function loadDisplaySettings(
  storage?: StorageMirror,
  root?: DisplayRoot,
): Promise<{ settings: DisplaySettings; mirrorError?: string }> {
  const [savedTextSize, savedMotion, savedGlass, savedLens, savedGlassQuality] = await Promise.all([
    getKv<unknown>('textSize'),
    getKv<unknown>('motion'),
    getKv<unknown>('glass'),
    getKv<unknown>('lens'),
    getKv<unknown>('glassQuality'),
  ])
  const mirror = storage ?? getLocalStorage()
  let mirrorError: string | undefined
  let localTextSize: string | null = null
  let localMotion: string | null = null
  let localGlass: string | null = null
  let localLens: string | null = null
  let localGlassQuality: string | null = null
  if (mirror) {
    try {
      localTextSize = mirror.getItem('textSize')
      localMotion = mirror.getItem('motion')
      localGlass = mirror.getItem('glass')
      localLens = mirror.getItem('lens')
      localGlassQuality = mirror.getItem('glassQuality')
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
    lens: isLensSetting(savedLens)
      ? savedLens
      : isLensSetting(localLens)
        ? localLens
        : DEFAULT_DISPLAY_SETTINGS.lens,
    glassQuality: isGlassQuality(savedGlassQuality)
      ? savedGlassQuality
      : isGlassQuality(localGlassQuality)
        ? localGlassQuality
        : DEFAULT_DISPLAY_SETTINGS.glassQuality,
  }
  if (root) {
    applyDisplaySettings(settings, root)
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('medreminder:glass-preferences-changed'))
    }
  }
  return { settings, mirrorError }
}

export async function saveDisplaySetting<K extends DisplaySettingKey>(
  key: K,
  value: DisplaySettings[K],
  storage?: StorageMirror,
  root?: DisplayRoot,
): Promise<string | undefined> {
  await setKv(key, value)
  if (root) {
    applyDisplaySetting(key, value, root)
    if (key === 'glass' || key === 'lens') {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('medreminder:glass-preferences-changed'))
      }
    }
  }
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
