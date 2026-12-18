import { createApp } from 'vue';
import ElementPlus from 'element-plus';
import zhCN from 'element-plus/es/locale/lang/zh-cn';
import 'element-plus/dist/index.css';
import './styles/base.css';
import App from './App.vue';
import { router } from './router';

createApp(App).use(router).use(ElementPlus, { locale: zhCN }).mount('#app');
