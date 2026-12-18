import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const api = 'http://127.0.0.1:8080'
export default defineConfig({
  plugins: [vue()],
  server: { proxy: { '^/(admin/|session$|login$|logout$|schema$|password$|health$)': api } },
  build: { rollupOptions: { output: { assetFileNames: 'assets/[hash][extname]' } } }
})
