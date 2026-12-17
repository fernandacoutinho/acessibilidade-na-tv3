import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        xfwd: true,
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyRequest, request) => {
            if (request.headers.host) {
              proxyRequest.setHeader('x-forwarded-host', request.headers.host)
            } else {
              proxyRequest.removeHeader('x-forwarded-host')
            }
            proxyRequest.setHeader(
              'x-forwarded-proto',
              request.socket.encrypted ? 'https' : 'http',
            )
          })
        },
      },
      '/uploads': 'http://127.0.0.1:3001',
      '/outputs': 'http://127.0.0.1:3001',
    },
  },
})
