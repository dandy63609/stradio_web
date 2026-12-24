import { statSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The download button turns on by itself once public/stradio.apk is a real build
// (over 1 MB). Restart `npm run dev` after adding the file.
const apk = statSync(new URL('./public/stradio.apk', import.meta.url), { throwIfNoEntry: false })
const apkReady = Boolean(apk && apk.size > 1_000_000)

// https://vite.dev/config/
export default defineConfig({
  define: { __APK_READY__: JSON.stringify(apkReady) },
  plugins: [
    tailwindcss(),
    react()
  ],
})
