import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import Components from 'unplugin-vue-components/vite'
import { VantResolver } from '@vant/auto-import-resolver'
import { VitePWA } from 'vite-plugin-pwa'
import { version as appVersion } from './package.json'

/**
 * 每次构建生成唯一构建号，用于判断服务器上是否有新部署。
 * 版本号在同一个版本内多次重新发布时不会变化，只看版本号会漏掉这类更新；
 * 构建号既能区分，又不需要在发布流程里手工维护。
 */
const buildId = `${appVersion}+${new Date().toISOString()}`

/**
 * 输出 /version.json：客户端通过它比对构建号，确认是否真的有新版本。
 * 该文件不会被 Service Worker 预缓存，请求始终走网络，避免读到旧值。
 */
function buildVersionManifest(): Plugin {
  const payload = JSON.stringify({
    name: 'haloquill',
    version: appVersion,
    buildId,
    builtAt: new Date().toISOString(),
  })
  return {
    name: 'haloquill-build-version',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: payload })
    },
  }
}

export default defineConfig({
  // 把 package.json 的语义化版本号与构建号注入前端，用于展示与更新检测。
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_BUILD_ID__: JSON.stringify(buildId),
  },
  plugins: [
    buildVersionManifest(),
    vue(),
    Components({
      resolvers: [VantResolver()],
      dts: 'src/components.d.ts',
    }),
    VitePWA({
      // 更新由 src/lib/appUpdate.ts 统一接管：检测到新版本后自动刷新页面。
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['favicon.svg', 'pwa-icon.svg'],
      // 改用自定义 SW：在资源缓存之外接管 Web Push 的系统通知与点击跳转。
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      manifest: {
        name: 'HaloQuill',
        short_name: 'HaloQuill',
        description: '为 Halo 打造的一站式写作与发布工作台',
        lang: 'zh-CN',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#18181b',
        background_color: '#fafafa',
        icons: [
          { src: '/pwa-icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: '/pwa-icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
        ],
      },
    }),
  ],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/app-api': {
        target: 'http://127.0.0.1:8787',
      },
      // 本地开发时把 /halo-api 反代到真实 Halo（剥离前缀）。
      // 通过环境变量 HALO_PROXY_TARGET 指定，例如 https://blog.example.com，
      // 避免把个人站点地址写进仓库。未设置时不启用该代理。
      ...(process.env.HALO_PROXY_TARGET
        ? {
            '/halo-api': {
              target: process.env.HALO_PROXY_TARGET,
              changeOrigin: true,
              secure: true,
              rewrite: (path: string) => path.replace(/^\/halo-api/, ''),
            },
          }
        : {}),
    },
  },
})
