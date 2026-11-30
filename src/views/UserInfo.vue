<template>
  <div class="user-info">
    <h3>个人资料</h3>
    <el-descriptions border :column="1" v-if="userInfo">
      <el-descriptions-item label="姓名">{{ userInfo.name }}</el-descriptions-item>
      <el-descriptions-item label="账号">{{ userInfo.username }}</el-descriptions-item>
      <el-descriptions-item label="角色">
        <el-tag :type="userInfo.role === 'admin' ? 'danger' : 'success'">
          {{ userInfo.role === 'admin' ? '管理员' : '普通成员' }}
        </el-tag>
      </el-descriptions-item>
    </el-descriptions>
    
    <div class="logout-box">
      <el-button type="danger" plain @click="handleLogout">退出登录</el-button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { ElMessageBox } from 'element-plus'

const router = useRouter()
const userStore = useUserStore()

// 直接从仓库读数据展示
const userInfo = computed(() => userStore.userInfo)

const handleLogout = () => {
  ElMessageBox.confirm('确定要退出登录吗?', '提示', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning'
  }).then(() => {
    userStore.logout()
    router.push('/login')
  }).catch(() => {})
}
</script>

<style scoped>
.user-info {
  padding: 20px;
}
.logout-box {
  margin-top: 30px;
  text-align: right;
}
</style>