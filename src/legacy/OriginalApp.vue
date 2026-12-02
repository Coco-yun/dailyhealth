<template>
  <el-container class="health-root-container" data-sfc="App.vue">
    <div v-html="pageHtml"></div>

    <ToastStack :items="toasts" @dismiss="dismissToast" />
    <NearTips :items="nearTips" />
    <DetailDialog :open="!!recordDialog" title="打卡记录详情" @close="closeRecordDetail">
      <div v-if="recordDialog" class="info-grid" style="margin-top:0;">
        <div v-for="item in recordDialog.items" :key="item.label" class="info-item" :style="item.full ? 'grid-column:1/-1;' : ''">
          <div class="info-label">{{ item.label }}</div><div class="info-value">{{ item.value }} <span v-if="item.badge" class="badge" :class="item.badge === '异常' ? 'bad' : 'ok'">{{ item.badge }}</span></div>
        </div>
      </div>
      <p v-else>记录不存在或无权访问。</p>
      <div class="form-actions"><button class="btn btn-primary" @click="openAllRecords">查看全部记录</button><button class="btn btn-outline" @click="closeRecordDetail">关闭</button></div>
    </DetailDialog>

    <div class="ai-widget" :class="aiWidgetClass()" :style="aiWidgetStyle()"
      onpointermove="moveAIDrag(event)" onpointerup="endAIDrag(event)" onpointercancel="endAIDrag(event)">
      <button class="ai-fab" :class="{ open: aiOpen }" @click="toggleAIPanel" onpointerdown="startAIDrag(event)" title="AI 健康助手">
        <span class="ai-fab-mark">AI</span>
        <span class="ai-fab-label">健康助手</span>
      </button>

      <transition name="ai-fade">
        <div v-if="aiOpen" class="ai-panel">
          <div class="ai-head" onpointerdown="startAIDrag(event)">
            <div>
              <strong>AI 健康助手</strong>
              <small>校园健康问答 · 仅供参考</small>
            </div>
            <button class="ai-close" @pointerdown.stop @click="closeAIPanel" title="关闭">×</button>
          </div>
          <div class="ai-messages">
            <div v-for="(m, i) in aiMessages" :key="i" class="ai-msg" :class="m.role">{{ m.text }}</div>
          </div>
          <div class="ai-quick">
            <button v-for="q in ['感冒发烧怎么办？', '总是熬夜怎么调整？', '考试焦虑怎么缓解？']" :key="q" @click="askQuick(q)">{{ q }}</button>
          </div>
          <div class="ai-input-row">
            <input v-model="aiInput" @keydown.enter="sendAIQuestion" placeholder="输入你的健康问题..." />
            <button @click="sendAIQuestion">发送</button>
          </div>
        </div>
      </transition>
    </div>
  </el-container>
</template>

<script>
import { inject } from 'vue'
import { ElContainer } from 'element-plus'
import ToastStack from './components/ToastStack.vue'
import NearTips from './components/NearTips.vue'
import DetailDialog from './components/DetailDialog.vue'
export default {
  name: 'OriginalApp',
  components: { ElContainer, ToastStack, NearTips, DetailDialog },
  setup() { return inject('legacyContext') }
}
</script>
