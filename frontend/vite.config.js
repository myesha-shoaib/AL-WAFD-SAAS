import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  server: {
    proxy: {
      "/files": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
        headers: {
          Host: "al-wafd.localhost",
        },
      },
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
        headers: {
          Host: "al-wafd.localhost",
        },
      },
    },
  },

  plugins: [react()],
})
