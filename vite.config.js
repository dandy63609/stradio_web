import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { cloudflare } from '@cloudflare/vite-plugin'

// Leaves the files listed in public/.assetsignore out of the upload
const leaveOutUnused = {
  name: 'leave-out-unused',
  apply: 'build',
  applyToEnvironment: (environment) => environment.name === 'client',
  writeBundle({ dir }) {
    const listed = readFileSync('public/.assetsignore', 'utf8').split(/\r?\n/)
    for (const file of listed) {
      if (file && !file.startsWith('#')) rmSync(join(dir, file), { force: true })
    }
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    cloudflare(), // runs worker/ and prepares the upload
    leaveOutUnused,
  ],
})
