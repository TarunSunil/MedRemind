import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getKv, setKv } from '../db'
import {
  loadDisplaySettings,
  saveDisplaySetting,
  type DisplayRoot,
  type StorageMirror,
} from './displaySettings'

vi.mock('../db', () => ({
  getKv: vi.fn(),
  setKv: vi.fn(),
}))

const localValues: Record<string, string> = {}
const storage: StorageMirror = {
  getItem: (key) => localValues[key] ?? null,
  setItem: (key, value) => {
    localValues[key] = value
  },
}

describe('display settings persistence', () => {
  beforeEach(() => {
    for (const key of Object.keys(localValues)) delete localValues[key]
    vi.mocked(getKv).mockImplementation(async <T>(key: string) => {
      const values: Record<string, unknown> = {
        textSize: 'xl',
        motion: 'reduced',
        glass: 'simple',
      }
      return values[key] as T | undefined
    })
    vi.mocked(setKv).mockResolvedValue('display-setting')
  })

  it('loads stored preferences and applies their first-paint attributes', async () => {
    localValues.textSize = 'xxl'
    const root: DisplayRoot = { dataset: {} }

    const result = await loadDisplaySettings(storage, root)

    expect(result.settings).toEqual({ textSize: 'xl', motion: 'reduced', glass: 'simple' })
    expect(root.dataset).toEqual({ text: 'xl', motion: 'reduced', glass: 'simple' })
    expect(getKv).toHaveBeenCalledWith('textSize')
    expect(getKv).toHaveBeenCalledWith('motion')
    expect(getKv).toHaveBeenCalledWith('glass')
  })

  it('defaults to normal text size when no size preference is saved', async () => {
    vi.mocked(getKv).mockImplementation(async <T>() => undefined as T | undefined)
    const root: DisplayRoot = { dataset: {} }

    const result = await loadDisplaySettings(storage, root)

    expect(result.settings.textSize).toBe('md')
    expect(root.dataset.text).toBe('md')
  })

  it('persists a changed preference to IndexedDB and localStorage without resetting others', async () => {
    const root: DisplayRoot = {
      dataset: { text: 'lg', motion: 'reduced', glass: 'simple' },
    }

    const mirrorError = await saveDisplaySetting('textSize', 'xxl', storage, root)

    expect(mirrorError).toBeUndefined()
    expect(setKv).toHaveBeenCalledWith('textSize', 'xxl')
    expect(localValues.textSize).toBe('xxl')
    expect(root.dataset).toEqual({ text: 'xxl', motion: 'reduced', glass: 'simple' })
  })
})
