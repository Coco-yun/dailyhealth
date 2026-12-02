import axios from 'axios'
import seed from '../../mock/db.json'
// 课堂本地模式通过 Vite 代理访问 json-server；静态展示模式仅使用虚构数据。
export const mode=import.meta.env.VITE_DATA_MODE || 'mock'
const key='dailyhealth-course-demo-v1'
const tokenKey='dailyhealth-flask-access-v1'
export function getAccessToken(){return sessionStorage.getItem(tokenKey)}
export function setAccessToken(token){if(token)sessionStorage.setItem(tokenKey,token);else sessionStorage.removeItem(tokenKey)}
function demoAdapter(config){
 return Promise.resolve().then(()=>{
 const db=JSON.parse(localStorage.getItem(key)||'null')||JSON.parse(JSON.stringify(seed));
 const [table,id]=config.url.replace(/^\//,'').split('/');const rows=db[table];if(!Array.isArray(rows))throw new Error('接口不存在');
 const method=config.method; const body=typeof config.data==='string'?JSON.parse(config.data):config.data;let data;
 if(method==='get'){data=id?rows.find(r=>String(r.id)===id):rows.filter(r=>Object.entries(config.params||{}).every(([k,v])=>String(r[k])===String(v)));if(!data)throw new Error('记录不存在')}
 else if(method==='post'){data={...body,id:body.id||crypto.randomUUID()};if(rows.some(r=>r.id===data.id))throw new Error('记录已存在');rows.push(data)}
 else {const i=rows.findIndex(r=>String(r.id)===id);if(i<0)throw new Error('记录不存在');if(method==='put'){data={...body,id:rows[i].id};rows[i]=data}else if(method==='delete'){rows.splice(i,1);data={}}else throw new Error('不支持的操作')}
 if(method!=='get')localStorage.setItem(key,JSON.stringify(db));return {data,status:200,statusText:'OK',headers:{},config}
 })
}
const request=axios.create({baseURL:import.meta.env.VITE_API_BASE||(mode==='flask'?'http://127.0.0.1:5000/api':import.meta.env.BASE_URL+'api'),timeout:8000,...(mode==='demo'?{adapter:demoAdapter}:{})})
request.interceptors.request.use(config=>{
 if(mode==='flask'){
  const token=getAccessToken();
  if(token)config.headers.Authorization='Bearer '+token;
  if(!['get','head','options'].includes(config.method) && !['/auth/login','/auth/register','/auth/reset-request','/auth/reset-status'].includes(config.url) && !token)throw new Error('请先登录');
 }
 return config
})
request.interceptors.response.use(r=>r.data,e=>Promise.reject(new Error(e.response?.data?.message||e.message||'请求失败')))
export default request
