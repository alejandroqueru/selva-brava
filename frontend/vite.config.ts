import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// `base` relativo para que funcione en GitHub Pages (/selva-brava/).
export default defineConfig({
  base: './',
  plugins: [react()],
})
