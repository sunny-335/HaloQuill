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

createApp(App).use(createPinia()).use(router).mount('#app')

setupAppUpdate()
