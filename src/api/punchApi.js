import request from './request'
export async function loginApi(username,password){const rows=await request.get('/users',{params:{username,password}});if(!rows.length)throw new Error('账号或密码错误');const {password:_,...user}=rows[0];return user}
export const getUsersApi=async()=> (await request.get('/users')).map(({password,...u})=>u)
export const getMyPunchesApi=userId=>request.get('/punches',{params:{userId}})
export const getAllPunchesApi=()=>request.get('/punches')
export const getPunchApi=id=>request.get('/punches/'+encodeURIComponent(id))
export const createPunchApi=data=>request.post('/punches',data)
export const getNoticesApi=()=>request.get('/notices')
export const createNoticeApi=data=>request.post('/notices',data)
export const updateNoticeApi=(id,data)=>request.put('/notices/'+encodeURIComponent(id),data)
export const deleteNoticeApi=id=>request.delete('/notices/'+encodeURIComponent(id))
export async function updateUserApi(id,fields){const old=await request.get('/users/'+encodeURIComponent(id));const {password,...u}=await request.put('/users/'+encodeURIComponent(id),{...old,...fields,id});return u}
