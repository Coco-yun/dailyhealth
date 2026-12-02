<template>
  <el-table :data="rows" class="health-summary-table" :row-class-name="rowClass" @row-click="$emit('select', $event.user.id)" empty-text="暂无学生记录">
    <el-table-column label="姓名" min-width="100"><template #default="{row}"><span class="link-name">{{row.user.name}}</span></template></el-table-column>
    <el-table-column prop="user.className" label="班级" min-width="130" />
    <el-table-column label="最新日期" min-width="110"><template #default="{row}">{{row.latest?.date || '-'}}</template></el-table-column>
    <el-table-column label="体温" min-width="85"><template #default="{row}">{{row.latest ? row.latest.temperature + ' ℃' : '-'}}</template></el-table-column>
    <el-table-column label="健康状况" min-width="110"><template #default="{row}"><span class="badge" :class="row.latest?.health === '健康' ? 'ok' : 'bad'">{{row.latest?.health || '未打卡'}}</span></template></el-table-column>
    <el-table-column label="连续天数" min-width="85"><template #default="{row}">{{row.streak}} 天</template></el-table-column>
    <el-table-column label="今日状态" min-width="100"><template #default="{row}"><span class="badge" :class="row.doneToday ? 'ok' : 'bad'">{{row.doneToday ? '已打卡' : '未打卡'}}</span></template></el-table-column>
  </el-table>
</template>
<script>
import { ElTable, ElTableColumn } from 'element-plus'
export default { name:'AdminSummaryTable', components:{ElTable,ElTableColumn}, props:{rows:{type:Array,required:true}}, emits:['select'], methods:{rowClass({row}){return row.doneToday?'clickable-row':'row-danger clickable-row'}} }
</script>
