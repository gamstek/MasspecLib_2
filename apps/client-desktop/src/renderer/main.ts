import { createApp } from 'vue'
import ElementPlus from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import 'element-plus/dist/index.css'
import App from './App.vue'
import { invokeIPC } from './ipc'

createApp(App)
  .provide('copyText', (text: string) => invokeIPC('delivery:copy-text', text))
  .use(ElementPlus, { locale: zhCn })
  .mount('#app')
