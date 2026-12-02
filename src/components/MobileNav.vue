<template>
  <div class="mobile-health-nav">
    <van-nav-bar title="校园健康打卡" :right-text="name" @click-right="$emit('navigate','profile')" />
    <van-notice-bar v-if="notice" :text="notice" left-icon="volume-o" @click="$emit('notice')" />
    <div class="mobile-tools"><van-button size="small" plain @click="$emit('desktop')">网页端</van-button><van-button size="small" plain @click="$emit('logout')">退出</van-button></div>
    <van-tabbar :model-value="active" :fixed="true" @change="select">
      <van-tabbar-item v-for="tab in tabs" :key="tab.id" :name="tab.id" :icon="tab.icon">{{tab.title}}</van-tabbar-item>
      <van-tabbar-item name="more" icon="apps-o">更多</van-tabbar-item>
    </van-tabbar>
    <van-popup v-model:show="more" position="bottom" round :style="{maxHeight:'75vh',overflow:'auto',paddingBottom:'env(safe-area-inset-bottom)'}">
      <van-cell-group title="全部功能"><van-cell v-for="entry in entries" :key="entry.id" :title="entry.pill" is-link @click="open(entry.id)" /></van-cell-group>
    </van-popup>
  </div>
</template>
<script>
import {NavBar as VanNavBar,NoticeBar as VanNoticeBar,Button as VanButton,Tabbar as VanTabbar,TabbarItem as VanTabbarItem,Popup as VanPopup,CellGroup as VanCellGroup,Cell as VanCell} from 'vant'
export default {name:'MobileNav',components:{VanNavBar,VanNoticeBar,VanButton,VanTabbar,VanTabbarItem,VanPopup,VanCellGroup,VanCell},props:{name:String,admin:Boolean,page:String,entries:Array,notice:String},emits:['navigate','notice','logout','desktop'],data(){return {more:false}},computed:{tabs(){return this.admin?[{id:'summary',title:'汇总',icon:'home-o'},{id:'employees',title:'学生',icon:'friends-o'},{id:'notice',title:'公告',icon:'volume-o'},{id:'profile',title:'我的',icon:'user-o'}]:[{id:'checkin',title:'首页',icon:'home-o'},{id:'checkinForm',title:'打卡',icon:'edit'},{id:'records',title:'记录',icon:'records-o'},{id:'profile',title:'我的',icon:'user-o'}]},active(){return this.tabs.some(t=>t.id===this.page)?this.page:'more'}},methods:{select(id){if(id==='more')this.more=true;else this.open(id)},open(id){this.more=false;this.$emit('navigate',id)}}}
</script>
