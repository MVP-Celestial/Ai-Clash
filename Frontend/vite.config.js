import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The 3D scene loads lazily, so Vite would find these late and reload them
  // mid-session, which gives React two copies of itself on the first run.
  optimizeDeps: {
    include: [
      'three',
      'three/addons/utils/BufferGeometryUtils.js',
      'three/addons/objects/Reflector.js',
      '@react-three/fiber',
      '@react-three/drei',
      '@react-three/postprocessing',
      'postprocessing',
      'gsap',
    ],
  },
  server: {
    // the Express server in ../Backend
    proxy: { '/api': 'http://localhost:3000' },
  },
})
