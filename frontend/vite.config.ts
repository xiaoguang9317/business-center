import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { staticPages } from './static-pages.ts'

// Dev: the UI runs on :5173 and proxies /api to the Go server on :8080.
// Build: output goes into the Go module so it is embedded in the binary.
// A separate frontend project on Vercel (VERCEL=1) builds to ./dist instead.
export default defineConfig({
  plugins: [react(), tailwindcss(), staticPages()],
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
    // BUILD_TARGET=embed (the backend's Vercel build) always embeds the UI in the Go server
    outDir: process.env.VERCEL && process.env.BUILD_TARGET !== 'embed' ? 'dist' : '../backend/web/dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 500,
    rollupOptions: {
      output: {
        // libraries change rarely: separate files stay cached between deploys
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (/[/\\]node_modules[/\\](react|react-dom|scheduler)[/\\]/.test(id)) return 'react'
          if (id.includes('react-router')) return 'router'
          if (id.includes('@tanstack')) return 'query'
          if (id.includes('lucide-react')) return 'icons'
          return 'vendor'
        },
      },
    },
  },
})
