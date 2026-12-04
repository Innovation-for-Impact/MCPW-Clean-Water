import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ command }) => ({
  plugins: [react()],
  base: command === 'build' ? '/MCPW-Clean-Water/' : '/',
  resolve: {
    alias: { '@': import.meta.dirname + '/src' },
  },
}))
