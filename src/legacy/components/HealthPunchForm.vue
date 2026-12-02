<template>
  <div class="health-punch-component">
    <el-form v-if="!mobile" ref="desktop" :model="form" :rules="rules" :show-message="true" @submit.prevent="submitDesktop">
      <div class="form-grid">
        <div class="form-group"><label class="form-label" for="temperature">体温（℃）<span class="req">*</span></label><el-form-item prop="temperature"><input class="input" id="temperature" v-model="form.temperature" type="number" step="0.1" min="34" max="45" placeholder="例如 36.5" @input="clear('temperature')" /></el-form-item></div>
        <div class="form-group"><label class="form-label" for="health">健康状况<span class="req">*</span></label><el-form-item prop="health"><select class="select" id="health" v-model="form.health" @change="clear('health')"><option value="">请选择</option><option v-for="option in healthOptions" :key="option">{{option}}</option></select></el-form-item></div>
        <div class="form-group"><label class="form-label" for="sleep">昨晚睡眠</label><select class="select" id="sleep" v-model="form.sleep"><option v-for="option in sleepOptions" :key="option" :value="option">{{option === '7-8小时' ? '7-8 小时（推荐）' : option}}</option></select></div>
        <div class="form-group"><label class="form-label" for="exercise">今日运动（分钟）</label><el-form-item prop="exercise"><input class="input" id="exercise" v-model="form.exercise" type="number" min="0" max="600" placeholder="例如 30" /></el-form-item></div>
        <div class="form-group"><label class="form-label" for="water">今日饮水（杯）</label><el-form-item prop="water"><input class="input" id="water" v-model="form.water" type="number" min="0" max="20" placeholder="例如 6" /></el-form-item></div>
        <div class="form-group"><label class="form-label" for="mood">心情状态</label><select class="select" id="mood" v-model="form.mood"><option v-for="option in moodOptions" :key="option">{{option}}</option></select></div>
        <div class="form-group full"><label class="form-label">症状上报（可多选）</label><div class="symptom-group"><label v-for="s in symptomOptions" :key="s"><input type="checkbox" :value="s" v-model="form.symptoms" /> {{s}}</label></div></div>
        <div class="form-group full"><label class="form-label" for="remark">备注</label><textarea class="textarea" id="remark" v-model="form.remark" placeholder="如有不适，请详细描述（选填）"></textarea></div>
      </div>
      <div class="form-actions"><button type="submit" class="btn btn-green">提交今日打卡</button><span class="status-note">提交后当天不可修改</span></div>
    </el-form>
    <div v-else class="health-phone" :class="{'health-phone-preview':preview}"><van-form @submit="submitMobile">
      <van-field v-model="form.temperature" type="number" label="体温（℃）" placeholder="例如 36.5" required :rules="[{validator:validTemp,message:'请输入 34–45℃ 的体温'}]" />
      <van-field label="健康状况" required :rules="[{validator:()=>!!form.health,message:'请选择健康状况'}]"><template #input><van-radio-group v-model="form.health"><van-radio v-for="s in healthOptions" :key="s" :name="s">{{s}}</van-radio></van-radio-group></template></van-field>
      <van-field label="昨晚睡眠"><template #input><select class="select" v-model="form.sleep"><option v-for="s in sleepOptions" :key="s">{{s}}</option></select></template></van-field>
      <van-field v-model="form.exercise" type="number" label="运动（分钟）" :rules="[{validator:v=>validOptional(v,600),message:'请输入 0–600'}]" />
      <van-field v-model="form.water" type="number" label="饮水（杯）" :rules="[{validator:v=>validOptional(v,20),message:'请输入 0–20'}]" />
      <van-field label="心情"><template #input><select class="select" v-model="form.mood"><option v-for="s in moodOptions" :key="s">{{s}}</option></select></template></van-field>
      <van-field label="症状"><template #input><van-checkbox-group v-model="form.symptoms"><van-checkbox v-for="s in symptomOptions" :key="s" :name="s">{{s}}</van-checkbox></van-checkbox-group></template></van-field>
      <van-field v-model="form.remark" type="textarea" label="备注" placeholder="选填" />
      <div class="health-mobile-submit"><van-button block round type="primary" native-type="submit">提交今日打卡</van-button><p class="status-note">提交后当天不可修改</p></div>
    </van-form></div>
  </div>
</template>
<script>
import {ElForm,ElFormItem} from 'element-plus'
import {Form as VanForm,Field as VanField,RadioGroup as VanRadioGroup,Radio as VanRadio,CheckboxGroup as VanCheckboxGroup,Checkbox as VanCheckbox,Button as VanButton} from 'vant'
export default {name:'HealthPunchForm',components:{ElForm,ElFormItem,VanForm,VanField,VanRadioGroup,VanRadio,VanCheckboxGroup,VanCheckbox,VanButton},props:{mobile:Boolean,preview:Boolean},emits:['submit'],data(){return {form:{temperature:'',health:'',sleep:'7-8小时',exercise:'',water:'',mood:'一般',symptoms:['无症状'],remark:''},healthOptions:['健康','轻微不适','发烧/咳嗽','其他异常'],sleepOptions:['7-8小时','8小时以上','6-7小时','少于6小时'],moodOptions:['很好','不错','一般','低落','焦虑'],symptomOptions:['咳嗽','发热','乏力','头痛','无症状']}},computed:{rules(){return {temperature:[{validator:(_r,v,cb)=>this.validTemp(v)?cb():cb(new Error('请输入 34–45℃ 的体温')),trigger:'blur'}],health:[{required:true,message:'请选择健康状况',trigger:'change'}],exercise:[{validator:(_r,v,cb)=>this.validOptional(v,600)?cb():cb(new Error('请输入 0–600')),trigger:'blur'}],water:[{validator:(_r,v,cb)=>this.validOptional(v,20)?cb():cb(new Error('请输入 0–20')),trigger:'blur'}]}}},methods:{validTemp(v){return String(v??'').trim()!=='' && Number.isFinite(Number(v)) && Number(v)>=34 && Number(v)<=45},validOptional(v,max){return v==='' || v==null || (Number.isFinite(Number(v)) && Number(v)>=0 && Number(v)<=max)},clear(prop){this.$refs.desktop?.clearValidate(prop)},async submitDesktop(){try{await this.$refs.desktop.validate();this.submitMobile()}catch{ /* field validation displayed by Element Plus */ }},submitMobile(){const f=this.form;if(!this.validTemp(f.temperature)||!this.healthOptions.includes(f.health)||!this.validOptional(f.exercise,600)||!this.validOptional(f.water,20))return;this.$emit('submit',{temperature:Number(f.temperature),health:f.health,sleep:f.sleep,exercise:Number(f.exercise)||0,water:Number(f.water)||0,mood:f.mood,symptoms:f.symptoms.filter(s=>s!=='无症状'),remark:f.remark.trim()})}}}
</script>
