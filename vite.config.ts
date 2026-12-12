import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Relative base => the build works on GitHub Pages, Netlify, Vercel or any subfolder.
export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    port: 5173,
    // during local dev, forward API calls to the Node backend
    proxy: {
      '/api': {
        target: process.env.VITE_DEV_API || 'http://localhost:8787',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 900,
  },
})
