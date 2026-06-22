import { defineConfig, devices } from '@playwright/test'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const apiDir = path.resolve(__dirname, '../api')

process.env.VITE_API_BASE_URL = process.env.VITE_API_BASE_URL || 'http://127.0.0.1:18011'
process.env.KYLIN_SENTINEL_MODE = process.env.KYLIN_SENTINEL_MODE || 'demo_mode'

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:15177',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  webServer: [
    {
      command: 'python -m uvicorn app.main:app --host 127.0.0.1 --port 18011',
      cwd: apiDir,
      port: 18011,
      timeout: 30_000,
      reuseExistingServer: false
    },
    {
      command: 'npx vite --host 127.0.0.1 --port 15177 --strictPort',
      cwd: __dirname,
      port: 15177,
      timeout: 30_000,
      reuseExistingServer: false
    }
  ],
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } }
    },
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 7'] }
    }
  ]
})
