import { defineStore } from 'pinia'
export const useLegacySession = defineStore('dailyhealth-original-session', {
  state: () => ({ session: null, page: 'checkin', authMode: 'login', profileTab: 'records', noticeDraft: null, dashTab: 'overview', metric: 'streak', searchKeyword: '', searchTab: 'all', searchHistory: [], recordFilter: { health: 'all', month: 'all' }, deptFilter: 'all', knowledgeCat: '全部', knowledgeSearch: '', petTab: 'hat' }),
  actions: { setSession(session) { this.session = session }, selectPage(page) { this.page = page } },
  persist: { storage: sessionStorage, pick: ['session'] }
})
export const useLegacyPunch = defineStore('dailyhealth-original-punch', {
  state: () => ({ records: [] }),
  actions: { initialize(records) { this.records = records }, add(record) { this.records.push(record) } }
})
