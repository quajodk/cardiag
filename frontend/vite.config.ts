import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // The 3D fault map (three.js) is its own ~630 kB chunk, loaded only when
    // that page opens, and the desktop app reads it from disk.
    chunkSizeWarningLimit: 700,
  },
})
