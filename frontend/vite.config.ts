import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Dev: the UI runs on :5173 and proxies /api to the Go server on :8080.
// Build: output goes into the Go module so it is embedded in the binary.
// On Vercel (VERCEL=1) it goes to ./dist instead, served as a static site.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    // IPv4 explicitly: "localhost" can resolve to ::1, which is blocked on some Windows setups
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': { target: process.env.API_URL ?? 'http://127.0.0.1:8080', changeOrigin: true },
      '/healthz': { target: process.env.API_URL ?? 'http://127.0.0.1:8080', changeOrigin: true },
    },
  },
  build: {
    outDir: process.env.VERCEL ? 'dist' : '../backend/web/dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 800,
  },
})
