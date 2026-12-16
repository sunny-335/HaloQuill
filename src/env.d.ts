/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/** 构建时从 package.json 注入的语义化版本号，如 "0.1.0"。 */
declare const __APP_VERSION__: string

/**
 * 构建时注入的唯一构建号（版本号 + 构建时间）。
 * 与服务器 /version.json 的 buildId 比对，可确认是否真的有新部署。
 */
declare const __APP_BUILD_ID__: string
