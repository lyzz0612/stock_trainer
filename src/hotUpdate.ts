import { Capacitor } from '@capacitor/core'
import { LiveUpdate } from '@capawesome/capacitor-live-update'

export type HotUpdateStatus = 'unavailable' | 'current' | 'ready' | 'failed'

export type HotUpdateResult = {
  status: HotUpdateStatus
  bundleId?: string
  message?: string
}

type HotUpdateManifest = {
  bundleId: string
  bundleUrl: string
  checksum?: string
  signature?: string
  minNativeVersion?: string
  apiVersion?: string
}

function compareVersions(left: string, right: string) {
  const a = left.split('.').map((value) => Number.parseInt(value, 10) || 0)
  const b = right.split('.').map((value) => Number.parseInt(value, 10) || 0)
  for (let index = 0; index < 3; index += 1) {
    if ((a[index] ?? 0) !== (b[index] ?? 0)) return (a[index] ?? 0) - (b[index] ?? 0)
  }
  return 0
}

const manifestUrl = import.meta.env.VITE_HOT_UPDATE_MANIFEST_URL?.trim()
const appToken = import.meta.env.VITE_APP_TOKEN?.trim()

function authHeaders() {
  return appToken ? { 'X-App-Token': appToken } : undefined
}

export async function notifyNativeAppReady() {
  if (!Capacitor.isNativePlatform()) return null
  return LiveUpdate.ready()
}

export async function checkForHotUpdate(): Promise<HotUpdateResult> {
  if (!Capacitor.isNativePlatform() || !manifestUrl) {
    return { status: 'unavailable', message: '当前环境未配置自托管热更' }
  }

  try {
    const response = await fetch(manifestUrl, {
      cache: 'no-store',
      headers: authHeaders(),
    })
    if (!response.ok) throw new Error(`manifest 请求失败：${response.status}`)

    const manifest = (await response.json()) as HotUpdateManifest
    if (!manifest.bundleId || !manifest.bundleUrl) {
      throw new Error('manifest 缺少 bundleId 或 bundleUrl')
    }

    if (manifest.apiVersion && import.meta.env.VITE_API_VERSION && manifest.apiVersion !== import.meta.env.VITE_API_VERSION) {
      throw new Error(`API 版本不兼容：${manifest.apiVersion}`)
    }

    const current = await LiveUpdate.getCurrentBundle()
    if (manifest.minNativeVersion) {
      const native = await LiveUpdate.getVersionName()
      if (compareVersions(native.versionName, manifest.minNativeVersion) < 0) {
        throw new Error(`原生版本过低，需要 ${manifest.minNativeVersion}`)
      }
    }
    if (current.bundleId === manifest.bundleId) {
      return { status: 'current', bundleId: manifest.bundleId, message: '当前已是最新版本' }
    }

    const bundleUrl = new URL(manifest.bundleUrl, manifestUrl).toString()
    await LiveUpdate.downloadBundle({
      url: bundleUrl,
      bundleId: manifest.bundleId,
      artifactType: 'zip',
      checksum: manifest.checksum,
      signature: manifest.signature,
    })
    await LiveUpdate.setNextBundle({ bundleId: manifest.bundleId })

    return { status: 'ready', bundleId: manifest.bundleId, message: '热更已下载，重启后生效' }
  } catch (error) {
    const message = error instanceof Error ? error.message : '热更检查失败'
    return { status: 'failed', message }
  }
}

export async function applyHotUpdate() {
  if (!Capacitor.isNativePlatform()) return false
  await LiveUpdate.reload()
  return true
}
