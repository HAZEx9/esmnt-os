import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// `vite build --mode artifact` makes the click-through preview: demo data, relative asset paths
// and hash routing, so it runs from any folder or a claude.ai artifact link.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: mode === 'artifact' ? './' : '/',
}))
