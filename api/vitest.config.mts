import fs from 'node:fs'
import { defineConfig } from 'vitest/config'

if (fs.existsSync('.env')) process.loadEnvFile('.env')

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
  },
})
