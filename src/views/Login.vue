<template>
  <div class="login-container">
    <el-card class="login-card">
      <template #header>
        <div class="card-header">
          <h2>健康打卡管理系统</h2>
        </div>
      </template>
      
      <el-form ref="loginFormRef" :model="loginForm" :rules="loginRules" label-width="80px">
        <el-form-item label="账号" prop="username">
          <el-input v-model="loginForm.username" placeholder="请输入账号" />
        </el-form-item>
        <el-form-item label="密码" prop="password">
          <el-input v-model="loginForm.password" type="password" placeholder="请输入密码" show-password />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleLogin" style="width: 100%">
            登 录
          </el-button>
        </el-form-item>
      </el-form>
      
      <div class="tips">
        <p>测试账号：admin / admin123 (管理员)</p>
        <p>测试账号：student1 / 123456 (普通成员)</p>
      </div>
    </el-card>
  </div>
</template>

<script setup>
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { login } from '@/api/punchApi'
import { useUserStore } from '@/stores/user'

const router = useRouter()
const userStore = useUserStore()
const loginFormRef = ref(null)
const loading = ref(false)

const loginForm = reactive({
  username: '',
  password: ''
})

const loginRules = {
  username: [{ required: true, message: '请输入账号', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
}

const handleLogin = () => {
  loginFormRef.value.validate(async (valid) => {
    if (valid) {
      loading.value = true
      try {
        // 1. 拿到所有用户的数据
        const res = await login()
        console.log('所有用户数据:', res)
        
        // 2. 在前端自己过滤匹配
        if (res && res.length > 0) {
          const user = res.find(
            u => u.username === loginForm.username.trim() && u.password === loginForm.password.trim()
          )
          
          if (user) {
            // 匹配成功
            userStore.setUser(user)
            ElMessage.success('登录成功')
            if (user.role === 'admin') {
              router.push('/admin/list')
            } else {
              router.push('/punch')
            }
          } else {
            // 匹配失败
            ElMessage.error('账号或密码错误')
          }
        } else {
          ElMessage.error('获取用户数据失败，请检查json-server')
        }
      } catch (error) {
        console.error(error)
        ElMessage.error('请求失败，请检查网络')
      } finally {
        loading.value = false
      }
    }
  })
}
</script>

<style scoped>
.login-container {
  height: 100vh;
  display: flex;
  justify-content: center;
  align-items: center;
  background-color: #f0f2f5;
}
.login-card {
  width: 400px;
}
.card-header {
  text-align: center;
}
.tips {
  font-size: 12px;
  color: #999;
  margin-top: 20px;
  text-align: center;
}
</style>