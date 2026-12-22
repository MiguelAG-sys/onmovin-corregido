import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,          // necesario en Codespaces / contenedores
    port: 5173,
    allowedHosts: true,  // permite el dominio *.app.github.dev de Codespaces
    proxy: {
      '/api': 'http://localhost:3001',
      '/socket.io': { target: 'http://localhost:3001', ws: true }
    }
  }
})
