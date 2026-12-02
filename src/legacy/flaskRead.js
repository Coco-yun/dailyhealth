import { readCore } from './dataBridge.js';
export function emptyCore(){return {users:[],records:[],notice:{title:'暂无公告',body:'',time:'',pinned:false},meals:[],workouts:[],leaves:[],bookmarks:[],contacts:[],resetRequests:[],pets:{},courses:[]};}
export async function readAuthorizedCore(api){
 const {user}=await api.get('/auth/me');
 if(!user?.id)throw new Error('登录状态无效');
 const reader={get(path,config){
  if(path==='/users' && user.role!=='admin')return Promise.resolve([user]);
  if(path==='/bookmarks')return api.get(path,{params:{userId:user.id}});
  return api.get(path,config);
 }};
 return readCore(reader);
}
