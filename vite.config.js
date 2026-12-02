import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

// Only split stable, independent foundation packages manually.
// Element Plus and Vant are intentionally left to Rollup's automatic
// dependency-graph splitting to avoid circular chunks between their internals.
function manualChunks(id) {
  const file = id.replaceAll('\\', '/')
  if (!file.includes('/node_modules/')) return

  if (/\/node_modules\/(vue|@vue\/(runtime-core|runtime-dom|reactivity|shared))\//.test(file)) {
    return 'vue-vendor'
  }

  if (file.includes('/node_modules/vue-router/')) return 'router-vendor'

  if (
    file.includes('/node_modules/pinia/') ||
    file.includes('/node_modules/pinia-plugin-persistedstate/')
  ) {
    return 'state-vendor'
  }

  if (file.includes('/node_modules/axios/')) return 'network-vendor'
  if (file.includes('/node_modules/dayjs/')) return 'date-vendor'

  // Do not add per-component or package-wide manual chunks for:
  // - element-plus
  // - @element-plus/icons-vue
  // - vant
  // - @vant/*
  // Rollup will group these modules according to their real import graph.
}

export default defineConfig({
  base: '/dailyhealth/',
  plugins: [vue()],
  resolve: {
    alias: { vue: 'vue/dist/vue.esm-bundler.js' }
  },
  server: {
  port: 5173,
  proxy: {
    '/dailyhealth/api': {
      target: process.env.VITE_DATA_MODE === 'flask'
        ? 'http://127.0.0.1:5000'
        : 'http://127.0.0.1:3001',
      changeOrigin: true,
      rewrite: path => path.replace(
        /^\/dailyhealth\/api/,
        process.env.VITE_DATA_MODE === 'flask' ? '/api' : ''
      )
    }
  }
},
preview: {
  proxy: {
    '/dailyhealth/api': {
      target: process.env.VITE_DATA_MODE === 'flask'
        ? 'http://127.0.0.1:5000'
        : 'http://127.0.0.1:3001',
      changeOrigin: true,
      rewrite: path => path.replace(
        /^\/dailyhealth\/api/,
        process.env.VITE_DATA_MODE === 'flask' ? '/api' : ''
      )
    }
  }
},
  build: {
    cssCodeSplit: true,
    rollupOptions: {
      input: {
        main: resolve('index.html'),
        legacy: resolve('legacy.html'),
        course: resolve('course.html')
      },
      output: { manualChunks }
    }
  }
})
