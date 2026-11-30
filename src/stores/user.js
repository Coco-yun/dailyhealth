import { defineStore } from 'pinia'

export const useUserStore = defineStore('user', {
  state: () => ({
    userInfo: null // 存储用户信息 { id, username, role, name }
  }),
  actions: {
    setUser(info) {
      this.userInfo = info
    },
    logout() {
      this.userInfo = null
    }
  },
  // 开启持久化（需要安装 pinia-plugin-persistedstate 并在 main.js 挂载）
  persist: true 
})