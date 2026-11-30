<template>
  <el-container class="center-container">
    <el-aside width="200px">
      <el-menu
        :default-active="$route.path"
        router
        class="center-menu"
      >
        <el-menu-item index="/center/info">
          <el-icon><User /></el-icon>
          <span>个人资料</span>
        </el-menu-item>
        <el-menu-item index="/center/records">
          <el-icon><Document /></el-icon>
          <span>我的记录</span>
        </el-menu-item>
      </el-menu>
    </el-aside>
    <el-main>
      <el-card>
        <router-view />
      </el-card>
    </el-main>
  </el-container>
</template>

<script setup>
import { User, Document } from '@element-plus/icons-vue'
</script>

<style scoped>
.center-container {
  height: calc(100vh - 60px); /* 假设有顶部导航60px */
  margin: 20px;
}
.center-menu {
  height: 100%;
}
</style>