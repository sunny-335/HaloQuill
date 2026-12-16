import { createApp } from 'vue'
import { createPinia } from 'pinia'
import 'vant/es/toast/style'
import 'vant/es/dialog/style'
import 'vant/es/image-preview/style'
import 'katex/dist/katex.min.css'
import './assets/main.css'
import './assets/content-widgets.css'
import App from './App.vue'
import router from './router'
import './lib/pwaInstall'
import { setupAppUpdate } from './lib/appUpdate'
import './stores/theme'

// 更新检查要在挂载前就绪：界面组件可能在 mounted 里主动确认构建号。
setupAppUpdate()

createApp(App).use(createPinia()).use(router).mount('#app')
