import { Capacitor, registerPlugin } from '@capacitor/core'
import { LiveUpdate } from '@capawesome/capacitor-live-update'

export type HotUpdateStatus = 'unavailable' | 'current' | 'ready' | 'failed'

export type HotUpdateResult = {
  status: HotUpdateStatus
  bundleId?: string
  message?: string
}

type HotUpdateManifest = {
  webVersion: string
  minNativeVersion?: string
  apiVersion?: string
  assets: Array<{ path: string; bytes: number; sha256: string }>
}

type DeltaUpdatePlugin = {
  download(options: { baseUrl: string; manifest: HotUpdateManifest }): Promise<{
    bundleId: string
    downloadedBytes: number
    downloadedFiles: number
    upToDate: boolean
  }>
}

const DeltaUpdate = registerPlugin<DeltaUpdatePlugin>('StockTrainerUpdate')

function compareVersions(left: string, right: string) {
  const a = left.split('.').map((value) => Number.parseInt(value, 10) || 0)
  const b = right.split('.').map((value) => Number.parseInt(value, 10) || 0)
  for (let index = 0; index < 3; index += 1) {
    if ((a[index] ?? 0) !== (b[index] ?? 0)) return (a[index] ?? 0) - (b[index] ?? 0)
  }
  return 0
}

const manifestUrl = import.meta.env.VITE_HOT_UPDATE_MANIFEST_URL?.trim()

export async function notifyNativeAppReady() {
  if (!Capacitor.isNativePlatform()) return null
  return LiveUpdate.ready()
}

export async function checkForHotUpdate(): Promise<HotUpdateResult> {
  if (!Capacitor.isNativePlatform() || !manifestUrl) {
    return { status: 'unavailable', message: '当前环境未配置网页差量更新' }
  }

  try {
    const response = await fetch(manifestUrl, { cache: 'no-store' })
    if (!response.ok) throw new Error(`更新清单请求失败：${response.status}`)

    const manifest = (await response.json()) as HotUpdateManifest
    if (!manifest.webVersion || !Array.isArray(manifest.assets)) {
      throw new Error('更新清单缺少 webVersion 或 assets')
    }

    if (manifest.apiVersion && import.meta.env.VITE_API_VERSION && manifest.apiVersion !== import.meta.env.VITE_API_VERSION) {
      throw new Error(`API 版本不兼容：${manifest.apiVersion}`)
    }

    if (manifest.minNativeVersion) {
      const native = await LiveUpdate.getVersionName()
      if (compareVersions(native.versionName, manifest.minNativeVersion) < 0) {
        throw new Error(`原生版本过低，需要 ${manifest.minNativeVersion}`)
      }
    }

    const current = await LiveUpdate.getCurrentBundle()
    if (current.bundleId === manifest.webVersion) {
      return { status: 'current', bundleId: manifest.webVersion, message: '当前已是最新版本' }
    }

    const baseUrl = new URL(`../web/${encodeURIComponent(manifest.webVersion)}/`, manifestUrl).toString()
    const result = await DeltaUpdate.download({ baseUrl, manifest })
    if (result.upToDate) {
      return { status: 'current', bundleId: result.bundleId, message: '当前已是最新版本' }
    }
    await LiveUpdate.setNextBundle({ bundleId: result.bundleId })

    return {
      status: 'ready',
      bundleId: result.bundleId,
      message: `差量更新已就绪（下载 ${result.downloadedFiles} 个文件），点击“应用热更”生效`,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : '更新检查失败'
    return { status: 'failed', message }
  }
}

export async function applyHotUpdate() {
  if (!Capacitor.isNativePlatform()) return false
  await LiveUpdate.reload()
  return true
}
