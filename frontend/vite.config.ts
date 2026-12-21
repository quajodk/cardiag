import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // The app runs in the system's webview, which can be older than the browsers
    // Vite targets by default. These are the targets Vite 5 used.
    target: ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari14'],
    // The 3D fault map (three.js) is its own ~630 kB chunk, loaded only when
    // that page opens, and the desktop app reads it from disk.
    chunkSizeWarningLimit: 700,
  },
})
