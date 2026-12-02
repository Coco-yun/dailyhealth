import test from 'node:test';
import assert from 'node:assert/strict';
import { readCore, writeCore, clone, migrateLegacyExtensions } from '../src/legacy/dataBridge.js';

function fixture() {
  const db = {
    users:[{id:'u1',username:'20230001',password:'123456',role:'user'}],
    punches:[{id:'p1',userId:'u1',date:'2026-12-01',temp:36.5,status:'健康',note:'旧记录'}],
    notices:[{id:'n1',title:'提醒',body:'正文',pinned:true}],
    meals:[],workouts:[],leaves:[],bookmarks:[],contacts:[],resetRequests:[],pets:[],courses:[]
  };
  const calls=[];
  const api={
    async get(path,opts){
      calls.push(['GET',path]); const [table,id]=path.slice(1).split('/'); const rows=db[table];
      if(!Array.isArray(rows)) throw new Error('missing '+table);
      if(id){const row=rows.find(r=>String(r.id)===decodeURIComponent(id));if(!row)throw new Error('not found');return clone(row)}
      return clone(rows.filter(r=>Object.entries(opts?.params||{}).every(([k,v])=>String(r[k])===String(v))));
    },
    async post(path,row){calls.push(['POST',path]);const table=path.slice(1);db[table].push(clone({...row,id:row.id||'generated'}));return clone(row)},
    async put(path,row){calls.push(['PUT',path]);const [table,id]=path.slice(1).split('/');const i=db[table].findIndex(r=>String(r.id)===decodeURIComponent(id));if(i<0)throw new Error('not found');db[table][i]=clone(row);return clone(row)},
    async delete(path){calls.push(['DELETE',path]);const [table,id]=path.slice(1).split('/');db[table]=db[table].filter(r=>String(r.id)!==decodeURIComponent(id));return {}}
  };
  return {db,calls,api};
}

test('reads core and all extension collections',async()=>{
  const {api,db}=fixture();
  db.meals.push({id:'m1',userId:'u1',date:'2026-12-02',breakfast:'豆浆'});
  db.pets.push({id:'u1',userId:'u1',type:'cat',name:'小猫'});
  db.bookmarks.push({id:'a1',articleId:'a1'});
  db.courses.push({id:'course-1',name:'数据结构',day:2});
  const result=await readCore(api);
  assert.equal(result.records[0].temperature,36.5);
  assert.equal(result.meals[0].breakfast,'豆浆');
  assert.equal(result.pets.u1.name,'小猫');
  assert.deepEqual(result.bookmarks,['a1']);
  assert.equal(result.courses[0].name,'数据结构');
});

test('writes extension CRUD across all supported tables',async()=>{
  const {api,db}=fixture();
  const before=await readCore(api), after=clone(before);
  after.meals.push({id:'m1',userId:'u1',date:'2026-12-02',breakfast:'豆浆'});
  after.workouts.push({id:'w1',userId:'u1',date:'2026-12-02',minutes:30});
  after.leaves.push({id:'l1',userId:'u1',status:'pending'});
  after.contacts.push({id:'c1',studentId:'u1',result:'已联系'});
  after.resetRequests.push({id:'rr1',studentId:'u1',status:'pending'});
  after.bookmarks.push('article-1');
  after.pets.u1={type:'cat',name:'小猫',fed:1};
  after.courses.push({id:'course-1',name:'数据结构',day:2});
  await writeCore(api,before,after);
  assert.equal(db.meals.length,1); assert.equal(db.workouts.length,1); assert.equal(db.leaves.length,1);
  assert.equal(db.contacts.length,1); assert.equal(db.resetRequests.length,1);
  assert.equal(db.bookmarks[0].articleId,'article-1'); assert.equal(db.pets[0].name,'小猫'); assert.equal(db.courses.length,1);
  const latest=await readCore(api); assert.equal(latest.pets.u1.name,'小猫'); assert.deepEqual(latest.bookmarks,['article-1']);
  const afterDelete=clone(latest); afterDelete.meals=[]; afterDelete.pets={}; afterDelete.bookmarks=[]; afterDelete.courses=[];
  await writeCore(api,latest,afterDelete); assert.equal(db.meals.length,0); assert.equal(db.pets.length,0); assert.equal(db.bookmarks.length,0); assert.equal(db.courses.length,0);
});

test('creates punch with both schemas and rejects duplicate day',async()=>{
  const {api,db}=fixture(); const before=await readCore(api),after=clone(before);
  after.records.push({id:'p-u1-2026-12-02',userId:'u1',date:'2026-12-02',temperature:36.7,health:'健康',remark:'测试'});
  await writeCore(api,before,after); assert.equal(db.punches[1].temp,36.7); assert.equal(db.punches[1].note,'测试');
  await assert.rejects(writeCore(api,before,after),/重复/); assert.equal(db.punches.length,2);
});

test('updates users without overwriting unrelated latest fields',async()=>{
  const {api,db}=fixture(); const before=await readCore(api),after=clone(before);
  db.users[0].dormitory='新宿舍'; after.users[0].password='new';
  await writeCore(api,before,after); assert.equal(db.users[0].dormitory,'新宿舍'); assert.equal(db.users[0].password,'new');
});

test('migrates local extension data only into empty server collections',async()=>{
  const {api,db}=fixture();
  const local={meals:[{id:'m-local',userId:'u1',date:'2026-12-02'}],workouts:[{id:'w-local',userId:'u1',minutes:20}],leaves:[],contacts:[],resetRequests:[],bookmarks:['article-local'],pets:{u1:{type:'cat',name:'本地宠物'}},courses:[{id:'course-local',name:'数学'}]};
  const server=await readCore(api); const count=await migrateLegacyExtensions(api,local,server);
  assert.equal(count,5); assert.equal(db.meals.length,1); assert.equal(db.workouts.length,1); assert.equal(db.bookmarks.length,1); assert.equal(db.pets.length,1); assert.equal(db.courses.length,1);
  // Existing server collection wins; repeated migration will not duplicate those records.
  const again=await readCore(api); const second=await migrateLegacyExtensions(api,local,again);
  assert.equal(second,0);
});

test('unchanged snapshot performs no writes',async()=>{
  const {api,calls}=fixture(); const before=await readCore(api); calls.length=0;
  await writeCore(api,before,clone(before)); assert.equal(calls.length,0);
});
