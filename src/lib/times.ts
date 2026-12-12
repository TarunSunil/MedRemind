const DEFAULTS: Record<number, string[]> = {
  1: ['09:00'],
  2: ['09:00', '21:00'],
  3: ['08:00', '13:30', '19:30'],
}

const toMin = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

const fmt = (minutes: number) =>
  `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

export function assignTimes(n: number, wake = '07:00', sleep = '23:00'): string[] {
  const count = Math.min(8, Math.max(1, Math.floor(Number.isFinite(n) ? n : 1)))
  if (DEFAULTS[count]) return [...DEFAULTS[count]]
  let start = toMin(wake) + 60
  let end = toMin(sleep) - 60
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    start = toMin('07:00') + 60
    end = toMin('23:00') - 60
  }
  const gap = (end - start) / (count - 1)

  return Array.from({ length: count }, (_, index) =>
    fmt(Math.round((start + index * gap) / 15) * 15),
  )
}

export function to12h(time: string): string {
  const [hours, minutes] = time.split(':').map(Number)
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`
}
