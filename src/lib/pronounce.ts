import { drugs } from './drugs'

const dictionary = new Map(
  drugs.map(({ name, say }) => [normalize(name), say]),
)

const smallNumbers = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
]

const tens = [
  '',
  '',
  'twenty',
  'thirty',
  'forty',
  'fifty',
  'sixty',
  'seventy',
  'eighty',
  'ninety',
]

function normalize(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, ' ').trim()
}

function underThousand(value: number): string {
  const words: string[] = []
  let remainder = value

  if (remainder >= 100) {
    words.push(smallNumbers[Math.floor(remainder / 100)], 'hundred')
    remainder %= 100
  }

  if (remainder >= 20) {
    words.push(tens[Math.floor(remainder / 10)])
    if (remainder % 10 > 0) words.push(smallNumbers[remainder % 10])
  } else if (remainder > 0 || words.length === 0) {
    words.push(smallNumbers[remainder])
  }

  return words.join(' ')
}

function numberWords(value: string): string {
  if (value.includes('.')) {
    const [whole, fraction] = value.split('.')
    return `${numberWords(whole)} point ${fraction
      .split('')
      .map((digit) => smallNumbers[Number(digit)])
      .join(' ')}`
  }

  const number = Number(value)
  if (!Number.isSafeInteger(number) || number < 0 || number >= 1_000_000) {
    return value
  }
  if (number < 1000) return underThousand(number)

  const thousands = Math.floor(number / 1000)
  const remainder = number % 1000
  return `${underThousand(thousands)} thousand${remainder ? ` ${underThousand(remainder)}` : ''}`
}

function strengthWords(value: string, unit: string) {
  const amount = numberWords(value)
  const normalizedUnit = unit.toLowerCase()
  const unitName =
    normalizedUnit === 'mg'
      ? Number(value) === 1
        ? 'milligram'
        : 'milligrams'
      : ['mcg', 'μg', 'µg'].includes(normalizedUnit)
        ? Number(value) === 1
          ? 'microgram'
          : 'micrograms'
        : normalizedUnit === 'ml'
          ? Number(value) === 1
            ? 'millilitre'
            : 'millilitres'
          : Number(value) === 1
            ? 'international unit'
            : 'international units'

  return `${amount} ${unitName}`
}

export function spokenName(name: string, say?: string): string {
  if (!name.trim()) return name

  const override = say?.trim()
  const unitStrengths: Array<{ value: string; unit: string }> = []
  let baseName = name.trim().replace(
    /(\d+(?:\.\d+)?)\s*(mg|mcg|μg|µg|ml|iu)(?![a-z])/gi,
    (_match, value: string, unit: string) => {
      unitStrengths.push({ value, unit })
      return ' '
    },
  )
  baseName = baseName.replace(/\s+/g, ' ').trim()

  const exactDictionarySay = dictionary.get(normalize(baseName))
  if (!exactDictionarySay && unitStrengths.length === 0) {
    const bareStrength = baseName.match(/^(.*?)\s+(\d+(?:\.\d+)?)$/)
    if (bareStrength) {
      baseName = bareStrength[1].trim()
      unitStrengths.push({ value: bareStrength[2], unit: '' })
    }
  }

  const pronunciation =
    override ||
    (exactDictionarySay ??
      dictionary.get(normalize(baseName)) ??
      (unitStrengths.length > 0 ? baseName : name))
  const spokenStrengths = unitStrengths.map(({ value, unit }) =>
    unit ? strengthWords(value, unit) : numberWords(value),
  )

  return [pronunciation, ...spokenStrengths].filter(Boolean).join(' ')
}
