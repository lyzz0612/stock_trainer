import type { CapacitorConfig } from '@capacitor/cli'

/// <reference types="@capawesome/capacitor-live-update" />

const config: CapacitorConfig = {
  appId: 'com.stocktrainer.app',
  appName: 'Stock Trainer',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
  },
  plugins: {
    LiveUpdate: {
      autoBlockRolledBackBundles: true,
      autoDeleteBundles: true,
      autoUpdateStrategy: 'none',
      defaultChannel: process.env.VITE_HOT_UPDATE_CHANNEL || 'production',
      httpTimeout: 60000,
      publicKey: process.env.VITE_HOT_UPDATE_PUBLIC_KEY,
      readyTimeout: 10000,
    },
  },
}

export default config
