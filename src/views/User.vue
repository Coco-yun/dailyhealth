<template>
  <div class="user">
    <h2>个人信息页</h2>
    <p>用户名：{{ userStore.userInfo?.username }}</p>
    <p>角色：{{ userStore.userInfo?.role }}</p>
    <button @click="goHome">返回首页</button>
  </div>
</template>

<script setup>
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/user'
const router = useRouter()
const userStore = useUserStore()

const goHome = () => {
  router.push('/home')
}
</script>
