<template>
  <van-cell-group inset title="我的打卡记录">
    <van-cell v-for="record in records" :key="record.id" :title="record.date" :label="record.remark || '无备注'" is-link @click="$emit('select',record.id)">
      <template #value><span>{{record.temperature}} ℃</span><br><van-tag :type="record.health==='健康'?'success':'danger'">{{record.health}}</van-tag></template>
    </van-cell>
    <van-empty v-if="!records.length" description="当前筛选条件下暂无记录" />
  </van-cell-group>
</template>
<script>
import {Cell as VanCell,CellGroup as VanCellGroup,Tag as VanTag,Empty as VanEmpty} from 'vant'
export default {name:'MobileRecords',components:{VanCell,VanCellGroup,VanTag,VanEmpty},props:{records:{type:Array,required:true}},emits:['select']}
</script>
