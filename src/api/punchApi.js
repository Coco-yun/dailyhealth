import request from './request'

// 登录校验
export function login() {
  return request.get('/users') // 直接拉取所有用户
}

// 查询单个用户信息
export function getUserInfo(uid) {
  return request.get(`/users/${uid}`)
}

// 查询本人全部打卡记录
export function getUserPunchList(uid) {
  return request.get('/punches', { params: { userId: uid } })
}

// 查询某日打卡
export function getDayPunch(uid, date) {
  return request.get('/punches', { params: { userId: uid, date } })
}