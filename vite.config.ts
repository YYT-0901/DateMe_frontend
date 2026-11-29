import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const target = process.env.DATEME_BACKEND_URL || 'http://127.0.0.1:8080'
const proxy = Object.fromEntries(['/api', '/healthz', '/readyz'].map((path) => [path, { target }]))

export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', strictPort: true, proxy },
  preview: { host: '127.0.0.1', strictPort: true, proxy },
})
