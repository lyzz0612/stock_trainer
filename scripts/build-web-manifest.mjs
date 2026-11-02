import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join, relative } from 'node:path'

const root = fileURLToPath(new URL('../dist/', import.meta.url))
const output = fileURLToPath(new URL('../dist/manifest.json', import.meta.url))

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const file = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await walk(file))
    else files.push(file)
  }
  return files
}

const files = await walk(root)
const assets = []
for (const file of files) {
  if (file === output) continue
  const content = await readFile(file)
  const info = await stat(file)
  assets.push({
    path: relative(root, file).replaceAll('\\', '/'),
    bytes: info.size,
    sha256: createHash('sha256').update(content).digest('hex'),
  })
}

const version = process.env.WEB_VERSION || new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
await mkdir(root, { recursive: true })
await writeFile(output, JSON.stringify({
  webVersion: version,
  minNativeVersion: '0.1.0',
  apiVersion: 'v1',
  entry: 'index.html',
  generatedAt: new Date().toISOString(),
  assets,
}, null, 2) + '\n')

console.log(`Generated dist/manifest.json for ${version} with ${assets.length} assets.`)
