import { createApp } from 'vue'
import { createPinia } from 'pinia'
import persistedstate from 'pinia-plugin-persistedstate'
import {
  ElAlert,
  ElButton,
  ElCard,
  ElCheckbox,
  ElContainer,
  ElDatePicker,
  ElDescriptions,
  ElDescriptionsItem,
  ElDialog,
  ElEmpty,
  ElFooter,
  ElForm,
  ElFormItem,
  ElHeader,
  ElInput,
  ElLoading,
  ElMain,
  ElMenu,
  ElMenuItem,
  ElStatistic,
  ElTable,
  ElTableColumn,
  ElTag
} from 'element-plus'
import 'element-plus/dist/index.css'
import App from './App.vue'
import router from './router'
import './style.css'

// 只注册课程演示页实际使用的 Element Plus 组件，避免全量插件注册。
const elementComponents = {
  ElAlert,
  ElButton,
  ElCard,
  ElCheckbox,
  ElContainer,
  ElDatePicker,
  ElDescriptions,
  ElDescriptionsItem,
  ElDialog,
  ElEmpty,
  ElFooter,
  ElForm,
  ElFormItem,
  ElHeader,
  ElInput,
  ElMain,
  ElMenu,
  ElMenuItem,
  ElStatistic,
  ElTable,
  ElTableColumn,
  ElTag
}

const pinia = createPinia()
pinia.use(persistedstate)

const app = createApp(App)
app.use(pinia)
app.use(router)

for (const [name, component] of Object.entries(elementComponents)) {
  app.component(name, component)
}
app.directive('loading', ElLoading.directive)

app.mount('#app')
