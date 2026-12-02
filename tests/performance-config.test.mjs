import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('course entry registers only used Element Plus components', () => {
  const source = read('src/main.js')
  assert(source.includes("from 'element-plus'"))
  assert(source.includes("app.directive('loading', ElLoading.directive)"))
  assert(!source.includes('app.use(ElementPlus)'))
  assert(!source.includes("import Vant from 'vant'"))
  assert(!source.includes('app.use(Vant)'))
})

test('production build keeps all three HTML entry points', () => {
  const config = read('vite.config.js')
  for (const entry of ["main: resolve('index.html')", "legacy: resolve('legacy.html')", "course: resolve('course.html')"]) {
    assert(config.includes(entry))
  }
})

test('production build keeps stable vendor chunks and avoids circular UI-library chunks', () => {
  const config = read('vite.config.js')

  // Stable foundation packages remain explicitly split.
  for (const chunk of ['vue-vendor', 'router-vendor', 'state-vendor', 'network-vendor', 'date-vendor']) {
    assert(config.includes(chunk), `Missing expected vendor chunk: ${chunk}`)
  }

  // Element Plus and Vant internals must not be force-split into per-component
  // chunks or shared chunks; Rollup handles their dependency graph automatically.
  assert(!config.includes('return `ep-'))
  assert(!config.includes('return `vant-'))
  assert(!config.includes("return 'ep-shared'"))
  assert(!config.includes("return 'vant-shared'"))
  assert(!config.includes('/node_modules/element-plus/es/components/'))
  assert(!config.includes('/node_modules/vant/(?:es|lib)/'))

  // Keep Vite's default chunk-size warning active; do not mask large bundles.
  assert(!config.includes('chunkSizeWarningLimit'))
})

test('legacy app and its CSS remain untouched and present', () => {
  assert(read('src/legacy/app.js').length > 170000)
  assert(read('src/legacy/styles.css').length > 50000)
  assert(read('src/legacy/ui-bridge.css').length > 2000)
})
