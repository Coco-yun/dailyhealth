<template>
  <div class="notice">
    <h2>通知公告</h2>
    <div class="notice-item" v-for="item in noticeList" :key="item.id">
      <h4>{{ item.title }}</h4>
      <p>{{ item.content }}</p>
      <span class="time">{{ item.time }}</span>
    </div>
    <button @click="goHome">返回首页</button>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import axios from 'axios'

const router = useRouter()
const noticeList = ref([])

const getNotice = async () => {
  const res = await axios.get('http://localhost:3000/notices')
  noticeList.value = res.data
}

const goHome = () => {
  router.push('/home')
}

onMounted(() => {
  getNotice()
})
</script>

<style scoped>
.notice {
  padding: 30px;
}
.notice-item {
  border: 1px solid #ccc;
  padding: 12px;
  margin: 10px 0;
  border-radius: 6px;
}
.time {
  color: #666;
  font-size: 14px;
}
button {
  margin-top: 10px;
  padding:6px 12px;
}
</style>
