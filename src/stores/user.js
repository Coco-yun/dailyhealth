import { defineStore } from 'pinia'

export const useUserStore = defineStore('user', {
  state: () => ({
    name: '',
    id: null
  }),
  actions: {
    setUser(info) {
      this.name = info.name
      this.id = info.id
    },
    clearUser() {
      this.name = ''
      this.id = null
    }
  },
  persist: true
})
