import {defineStore} from 'pinia'
import {loginApi,updateUserApi} from '../api/punchApi'
export const useUserStore=defineStore('course-user',{state:()=>({user:null}),getters:{loggedIn:s=>!!s.user,isAdmin:s=>s.user?.role==='admin'},actions:{async login(username,password){this.user=await loginApi(username,password)},async update(fields){this.user=await updateUserApi(this.user.id,fields)},logout(){this.user=null}},persist:true})
