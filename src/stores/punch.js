import { defineStore } from 'pinia'

export const usePunchStore = defineStore('punch', {
  state: () => ({
    continueDay: 0,
    lastPunchDate: ''
  }),
  actions: {
    doPunch() {
      const today = new Date().toDateString()
      if (this.lastPunchDate === today) {
        alert('今天已经打卡过啦！')
        return
      }
      // 计算昨天日期
      const lastDay = new Date(this.lastPunchDate)
      const yesterday = new Date()
      yesterday.setDate(yesterday.getDate() - 1)

      if (lastDay.toDateString() === yesterday.toDateString()) {
        this.continueDay += 1
      } else {
        this.continueDay = 1
      }
      this.lastPunchDate = today
    }
  },
  persist: true
})
