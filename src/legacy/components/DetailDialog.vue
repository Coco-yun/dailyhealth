<template>
  <el-dialog :model-value="open" :title="title" width="560px" append-to-body align-center class="health-detail-dialog" modal-class="health-detail-overlay" :close-on-click-modal="true" @update:model-value="onModel">
    <slot />
  </el-dialog>
</template>
<script>
import {ElDialog} from 'element-plus'
export default {name:'DetailDialog',components:{ElDialog},props:{open:Boolean,title:String},emits:['close'],methods:{onModel(value){if(!value && this.open)this.$emit('close')}}}
</script>
