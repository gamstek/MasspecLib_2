import { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import vue from '@vitejs/plugin-vue'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'

const candidateOut = process.env.MASSPEC_BUILD_OUT
const candidateBuild = (name: string) => candidateOut ? { outDir: resolve(candidateOut, name) } : {}

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      ...candidateBuild('main'),
      rollupOptions: {
        input: {
          index: resolve('legacy/main/index.ts'),
          'offline-delivery-worker': resolve('legacy/main/offline-delivery-worker.ts'),
          'analysis-worker': resolve('legacy/main/analysis/worker.ts'),
          'audit-worker': resolve('legacy/main/audit/worker.ts')
        }
      }
    }
  },
  preload: { plugins: [externalizeDepsPlugin()], build: { ...candidateBuild('preload'),rollupOptions:{input:{index:resolve('legacy/preload/index.ts')}} } },
  renderer: {
    root: resolve('legacy/renderer'),
    build: {...candidateBuild('renderer'),rollupOptions:{input:resolve('legacy/renderer/index.html')}},
    resolve: { alias: { '@renderer': resolve('legacy/renderer/src') } },
    plugins: [
      vue(),
      AutoImport({
        imports: ['vue', 'vue-router'],
        resolvers: [ElementPlusResolver()],
        dts: false
      }),
      Components({ resolvers: [ElementPlusResolver()], dts: false })
    ]
  }
})
