<template>
  <div class="punch-container">
    <el-card class="punch-card">
      <template #header>
        <div class="header">
          <h2>每日健康打卡</h2>
          <el-button type="primary" plain size="small" @click="$router.push('/center/info')">去个人中心</el-button>
        </div>
      </template>

      <el-form :model="form" label-width="100px">
        <el-form-item label="当前打卡人">
          <el-tag type="success">{{ userStore.userInfo?.name }}</el-tag>
        </el-form-item>
        
        <el-form-item label="今日体温">
          <el-input v-model="form.temp" type="number" placeholder="例如 36.5" style="width: 200px">
            <template #append>℃</template>
          </el-input>
        </el-form-item>

        <el-form-item label="健康状况">
          <el-radio-group v-model="form.status">
            <el-radio label="正常">正常</el-radio>
            <el-radio label="发热">发热</el-radio>
            <el-radio label="咳嗽">咳嗽</el-radio>
          </el-radio-group>
        </el-form-item>

        <el-form-item label="备注说明">
          <el-input v-model="form.note" type="textarea" placeholder="如有不适请填写具体症状" />
        </el-form-item>

        <el-form-item>
          <el-button type="primary" :loading="loading" @click="submitPunch">提交打卡</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card class="record-card" v-if="myRecords.length > 0">
      <template #header>
        <h3>我的最近记录</h3>
      </template>
      <el-timeline>
        <el-timeline-item v-for="item in myRecords" :key="item.id" :timestamp="item.date" placement="top">
          <el-card shadow="hover">
            <p><strong>体温：</strong>{{ item.temp }} ℃</p>
            <p><strong>状态：</strong>{{ item.status }}</p>
            <p><strong>备注：</strong>{{ item.note || '无' }}</p>
          </el-card>
        </el-timeline-item>
      </el-timeline>
    </el-card>
  </div>
</template>

<script setup>
import { ref, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { ElMessage } from 'element-plus'
import request from '@/api/request' // 使用统一的 axios 封装

const router = useRouter()
const userStore = useUserStore()
const loading = ref(false)
const myRecords = ref([])

const form = ref({
  temp: '36.5',
  status: '正常',
  note: ''
})

// 获取今天的日期 yyyy-MM-dd
const getToday = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}

// 获取当前用户的打卡记录
const fetchMyRecords = async () => {
  if (!userStore.userInfo) return
  try {
    // 严格按照接口文档的 userId 查询
    const res = await request.get('/punches', { params: { userId: userStore.userInfo.id } })
    myRecords.value = res.sort((a, b) => new Date(b.date) - new Date(a.date)) // 按日期倒序
  } catch (error) {
    console.error(error)
  }
}

// 提交打卡
const submitPunch = async () => {
  if (!form.value.temp) {
    ElMessage.warning('请填写体温')
    return
  }
  loading.value = true
  try {
    // 严格按照接口文档的字段提交
    const data = {
      userId: userStore.userInfo.id,
      date: getToday(),
      temp: Number(form.value.temp),
      status: form.value.status,
      note: form.value.note
    }
    await request.post('/punches', data)
    ElMessage.success('打卡成功！')
    form.value.note = '' // 清空备注
    fetchMyRecords() // 刷新列表
  } catch (error) {
    ElMessage.error('打卡失败，请重试')
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  fetchMyRecords()
})
</script>

<style scoped>
.punch-container {
  max-width: 800px;
  margin: 20px auto;
  padding: 0 20px;
}
.punch-card, .record-card {
  margin-bottom: 20px;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.header h2 {
  margin: 0;
  color: #303133;
}
.record-card h3 {
  margin: 0;
}
</style>