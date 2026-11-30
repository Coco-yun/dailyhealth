import { defineStore } from 'pinia'

export const useNoticeStore = defineStore('notice', {
  state: () => ({
    list: []
  }),
  actions: {
    addNotice(item) {
      this.list.push(item)
    },
    clearNotice() {
      this.list = []
    }
  },
  persist: true
})
