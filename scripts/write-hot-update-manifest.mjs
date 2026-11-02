import { readFile, writeFile } from 'node:fs/promises'

const distManifest = JSON.parse(await readFile('dist/manifest.json', 'utf8'))
const bundleId = process.env.WEB_VERSION || distManifest.webVersion
const bundleUrl = process.env.HOT_UPDATE_BUNDLE_URL || `./stock-trainer-web-${bundleId}.zip`

const manifest = {
  bundleId,
  bundleUrl,
  checksum: process.env.HOT_UPDATE_CHECKSUM || undefined,
  signature: process.env.HOT_UPDATE_SIGNATURE || undefined,
  minNativeVersion: distManifest.minNativeVersion,
  apiVersion: distManifest.apiVersion,
  publishedAt: new Date().toISOString(),
}

await writeFile('dist/hot-update.json', JSON.stringify(manifest, null, 2) + '\n')
console.log(`Generated dist/hot-update.json for ${bundleId}.`)
