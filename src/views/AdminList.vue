<template>
  <div class="admin-container">
    <el-card>
            <template #header>
        <div class="card-header">
          <h2>管理员数据汇总中心</h2>
          <!-- 在这里加一个去个人中心的按钮 -->
          <div>
            <el-button type="primary" plain @click="$router.push('/center/info')" style="margin-right: 10px;">
              去个人中心
            </el-button>
            <el-tag type="info" effect="dark">当前演示账号：管理员</el-tag>
            <el-button type="success" @click="$router.push('/punch')">去打卡</el-button>
          </div>
        </div>
      </template>

      <!-- 数据统计卡片 -->
      <el-row :gutter="20" style="margin-bottom: 20px;">
        <el-col :span="8">
          <el-card shadow="hover" class="stat-card">
            <div class="stat-title">系统总人数</div>
            <div class="stat-value">{{ totalUsers }}</div>
          </el-card>
        </el-col>
        <el-col :span="8">
          <el-card shadow="hover" class="stat-card">
            <div class="stat-title">今日已打卡</div>
            <div class="stat-value" style="color: #67C23A;">{{ todayCheckedCount }}</div>
          </el-card>
        </el-col>
        <el-col :span="8">
          <el-card shadow="hover" class="stat-card">
            <div class="stat-title">今日未打卡</div>
            <div class="stat-value" style="color: #F56C6C;">{{ totalUsers - todayCheckedCount }}</div>
          </el-card>
        </el-col>
      </el-row>

      <!-- 表格区域 -->
      <el-table :data="tableData" v-loading="loading" style="width: 100%" border stripe>
        <el-table-column prop="name" label="姓名" width="150" />
        <el-table-column prop="username" label="账号" width="150" />
        <el-table-column label="今日打卡状态" width="150">
          <template #default="{ row }">
            <el-tag v-if="row.checked" type="success">已打卡</el-tag>
            <el-tag v-else type="danger">未打卡</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="date" label="打卡日期" width="150" />
        <el-table-column label="体温 (℃)" width="120">
          <template #default="{ row }">
            <span v-if="row.checked">{{ row.temp }}</span>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="健康状况" width="120">
          <template #default="{ row }">
            <span v-if="row.checked">{{ row.status }}</span>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column prop="note" label="备注">
          <template #default="{ row }">
            <span v-if="row.checked">{{ row.note || '无' }}</span>
            <span v-else>-</span>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import request from '@/api/request'

const loading = ref(false)
const users = ref([])
const punches = ref([])

// 获取今天的日期 (yyyy-MM-dd)
const getToday = () => {
  const d = new Date()
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const today = getToday()

// 计算今日已打卡人数
const todayCheckedCount = computed(() => {
  return tableData.value.filter(item => item.checked).length
})

// 总人数
const totalUsers = computed(() => users.value.length)

// 组装表格数据（核心业务逻辑：全量用户左连接今日打卡记录）
const tableData = computed(() => {
  return users.value.map(user => {
    // 查找该用户今天的打卡记录
    const record = punches.value.find(
      p => p.userId === user.id && p.date === today
    )
    
    if (record) {
      return {
        ...user,
        checked: true,
        date: record.date,
        temp: record.temp,
        status: record.status,
        note: record.note
      }
    } else {
      return {
        ...user,
        checked: false,
        date: '-',
        temp: '-',
        status: '-',
        note: '-'
      }
    }
  })
})

const fetchData = async () => {
  loading.value = true
  try {
    // 并行请求用户表和打卡表
    const [usersRes, punchesRes] = await Promise.all([
      request.get('/users'),
      request.get('/punches')
    ])
    users.value = usersRes
    punches.value = punchesRes
  } catch (error) {
    console.error('获取管理员数据失败', error)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  fetchData()
})
</script>

<style scoped>
.admin-container {
  padding: 20px;
}
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.stat-card {
  text-align: center;
}
.stat-title {
  color: #909399;
  font-size: 14px;
  margin-bottom: 10px;
}
.stat-value {
  font-size: 28px;
  font-weight: bold;
  color: #303133;
}
</style>