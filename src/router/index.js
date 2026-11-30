import { createRouter, createWebHashHistory } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { ElMessage } from 'element-plus'

const routes = [
  // 1. 登录页
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/Login.vue')
  },
  // 2. 根路径默认重定向
  {
    path: '/',
    redirect: '/punch' 
  },
  // 3. 打卡页
  {
    path: '/punch',
    component: () => import('@/views/PunchHome.vue') 
  },
  // 4. 管理员页面
  {
    path: '/admin/list',
    component: () => import('@/views/AdminList.vue')
  },
  // 5. 个人中心
  {
    path: '/center',
    component: () => import('@/views/UserCenter.vue'),
    redirect: '/center/info',
    children: [
      {
        path: 'info',
        name: 'UserInfo',
        component: () => import('@/views/UserInfo.vue')
      },
      {
        path: 'records',
        name: 'UserRecords',
        component: () => import('@/views/UserRecords.vue')
      }
    ]
  },
  // 6. 通配符兜底（解决空路径或乱输路径的白屏）
  {
    path: '/:pathMatch(.*)*',
    redirect: '/login' 
  }
]

const router = createRouter({
  history: createWebHashHistory(), // 确保用的是 hash 模式
  routes
})

// 路由守卫（最新版写法）
// 路由守卫
// 终极测试守卫
// 真实的业务路由守卫
router.beforeEach((to, from) => {
  // 从 Pinia 获取用户状态
  const userStore = useUserStore()
  const isLogin = userStore.userInfo !== null

  // 1. 如果去登录页，直接放行
  if (to.path === '/login') {
    return true
  }

  // 2. 如果没登录，强制踢回登录页
  if (!isLogin) {
    ElMessage.warning('请先登录')
    return '/login'
  }

  // 3. 管理员权限拦截
  if (to.path.includes('/admin') && userStore.userInfo.role !== 'admin') {
    ElMessage.error('无权访问该页面')
    return '/punch'
  }

  // 4. 正常放行
  return true
})

export default router