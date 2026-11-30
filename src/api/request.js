import axios from 'axios'
import { showToast, closeToast } from 'vant' // 注意这里改成了 Vant 4 的写法

const service = axios.create({
  baseURL: 'http://localhost:3000', // json-server 地址
  timeout: 5000
})

service.interceptors.request.use(config => {
  showToast({ type: 'loading', message: '加载中...', duration: 0 }) // 开启 loading
  return config
})

service.interceptors.response.use(
  res => {
    closeToast() // 关闭 loading
    return res.data
  },
  err => {
    closeToast() // 关闭 loading
    alert('请求失败：' + err.message)
    return Promise.reject(err)
  }
)

export default service