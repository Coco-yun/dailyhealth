<template>
  <div class="user-records">
    <h3>我的打卡记录</h3>
    
    <el-table :data="recordList" v-loading="loading" border style="width: 100%">
      <el-table-column prop="date" label="打卡日期" width="180" />
      <el-table-column prop="temp" label="体温(℃)" width="120" />
      <el-table-column prop="status" label="健康状况" width="120">
        <template #default="{ row }">
          <el-tag :type="row.status === '正常' ? 'success' : 'danger'">
            {{ row.status }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="note" label="备注" />
    </el-table>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { getUserPunchList } from '@/api/punchApi'
import { useUserStore } from '@/stores/user'
import { ElMessage } from 'element-plus'

const userStore = useUserStore()
const recordList = ref([])
const loading = ref(false)

const fetchRecords = async () => {
  if (!userStore.userInfo) return
  loading.value = true
  try {
    const res = await getUserPunchList(userStore.userInfo.id)
    // 按日期倒序排列
    recordList.value = res.sort((a, b) => new Date(b.date) - new Date(a.date))
  } catch (error) {
    ElMessage.error('获取记录失败')
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  fetchRecords()
})
</script>

<style scoped>
.user-records {
  padding: 20px;
}
</style>