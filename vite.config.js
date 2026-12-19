import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // In development React runs on 5173 and the API on 5000. The proxy makes both
    // look like one address, exactly as on Render, so the login cookie just works.
    proxy: { '/api': process.env.API_URL || 'http://localhost:5000' },
  },
})
