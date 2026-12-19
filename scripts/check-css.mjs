import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

const directory = 'dist/assets'
const files = (await readdir(directory)).filter((file) => file.endsWith('.css'))
let violations = 0

for (const file of files) {
  const css = await readFile(join(directory, file), 'utf8')
  for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const declarations = match[2]
    if (/-webkit-backdrop-filter\s*:/i.test(declarations) && !/(^|;)\s*backdrop-filter\s*:/i.test(declarations)) {
      console.error(`${file}: prefixed backdrop-filter has no standard declaration in the same rule`)
      violations++
    }
  }
}

if (files.length === 0) {
  console.error(`No CSS assets found in ${directory}`)
  process.exitCode = 1
} else if (violations > 0) {
  process.exitCode = 1
} else {
  console.log(`CSS regression guard passed (${files.length} asset files).`)
}
