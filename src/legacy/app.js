import request, { mode, getAccessToken, setAccessToken } from '../api/request.js';
import { readAuthorizedCore, emptyCore } from './flaskRead.js';
import { writeAuthorizedCore } from './flaskWrite.js';
const flaskMode = mode === 'flask';
import { clone, readCore, writeCore, migrateLegacyExtensions } from './dataBridge.js';
import { isAdminUser, isStudentUser, canReadRecord, canManageStudent } from './permissions.js';
import { createApp, ref, nextTick, computed, watch } from 'vue';
import { createPinia } from 'pinia';
import persistedstate from 'pinia-plugin-persistedstate';
import { createRouter, createWebHashHistory } from 'vue-router';
import { useLegacySession, useLegacyPunch } from './stores.js';
import { routes, pathFor, allowedPath } from './routes.js';
import 'element-plus/dist/index.css';
import 'vant/lib/index.css';
import './styles.css';
import './ui-bridge.css';
import AdminSummaryTable from './components/AdminSummaryTable.vue';
import HealthPunchForm from './components/HealthPunchForm.vue';
import MobileNav from './components/MobileNav.vue';
import MobileRecords from './components/MobileRecords.vue';

/* ============ 数据层（Axios 核心数据 + 本地扩展功能） ============ */
const DB_KEY = 'campus_health_db_v1';
const DB_VERSION_KEY = 'campus_health_db_version';
const DB_VERSION = 2;
const SESSION_KEY = flaskMode ? 'campus_health_flask_session_v1' : 'campus_health_session_v1';
const PET_POS_KEY = 'campus_health_pet_pos_v1';
const AI_POS_KEY = 'campus_health_ai_pos_v1';
const EXTENSION_MIGRATION_KEY = 'campus_health_extension_api_migrated_v1';

const DEFAULT_COURSES = [
  { id: 'c1', name: '高等数学', day: 1, time: '08:00-09:40', teacher: '王老师', room: '教三301' },
  { id: 'c2', name: '大学英语', day: 1, time: '10:00-11:40', teacher: '刘老师', room: '外语楼205' },
  { id: 'c3', name: '数据结构', day: 2, time: '08:00-09:40', teacher: '陈老师', room: '信息楼A302' },
  { id: 'c4', name: '计算机网络', day: 2, time: '14:00-15:40', teacher: '赵老师', room: '信息楼B401' },
  { id: 'c5', name: '线性代数', day: 3, time: '08:00-09:40', teacher: '孙老师', room: '教二108' },
  { id: 'c6', name: '操作系统', day: 4, time: '10:00-11:40', teacher: '周老师', room: '信息楼A201' },
  { id: 'c7', name: '体育', day: 5, time: '16:00-17:30', teacher: '吴老师', room: '体育馆' }
];

function demoDate(offset) {
  const d = new Date(); d.setDate(d.getDate() - offset); return dateStr(d);
}
function defaultDB() {
  const demoUsers = [
    { id: 'u1', username: '20230001', password: '123456', name: '张三', studentId: '20230001', className: '计算机2301班', dormitory: '3栋502', role: 'user', phone: '13800001001' },
    { id: 'u2', username: '20230002', password: '123456', name: '李四', studentId: '20230002', className: '计算机2301班', dormitory: '3栋503', role: 'user', phone: '13800001002' },
    { id: 'u5', username: '20230004', password: '123456', name: '赵六', studentId: '20230004', className: '计算机2301班', dormitory: '3栋504', role: 'user', phone: '13800001004' },
    { id: 'u6', username: '20230005', password: '123456', name: '刘敏', studentId: '20230005', className: '计算机2301班', dormitory: '3栋601', role: 'user', phone: '13800001005' },
    { id: 'u3', username: '20230003', password: '123456', name: '王五', studentId: '20230003', className: '软件2302班', dormitory: '5栋201', role: 'user', phone: '13800001003' },
    { id: 'u7', username: '20230006', password: '123456', name: '陈静', studentId: '20230006', className: '软件2302班', dormitory: '5栋202', role: 'user', phone: '13800001006' },
    { id: 'u8', username: '20230007', password: '123456', name: '周杰', studentId: '20230007', className: '网络2303班', dormitory: '6栋301', role: 'user', phone: '13800001007' },
    { id: 'u4', username: 'counselor', password: 'admin123', name: '李老师', studentId: 'T001', className: '计算机2301班', dormitory: '教工宿舍', role: 'admin', phone: '13800000000' }
  ];
  const demoRecords = [];
  const demoWorkouts = [];
  const demoMeals = [];
  const sleepList = ['7.5小时', '8小时', '6.5小时', '8.5小时', '7小时'];
  const moodList = ['不错', '平静', '开心', '一般', '充实'];
  demoUsers.filter(u => u.role !== 'admin').forEach((u, ui) => {
    for (let day = 6; day >= 0; day--) {
      if (day > 0 && (ui + day) % 5 === 0) continue;
      const ill = (ui === 4 && day === 0);
      demoRecords.push({
        id: 'rec_' + u.id + '_' + day, userId: u.id, date: demoDate(day),
        temperature: ill ? 37.8 : +(36.3 + ((ui + day) % 6) * 0.1).toFixed(1),
        health: ill ? '不适（咳嗽）' : '健康', sleep: sleepList[(ui + day) % 5],
        exercise: 20 + ((ui + day) % 4) * 10, water: 5 + ((ui + day) % 4),
        mood: moodList[(ui + day) % 5], symptoms: ill ? ['咳嗽'] : [],
        remark: ill ? '昨晚受凉，有点咳嗽，已报备辅导员' : '',
        createdAt: demoDate(day) + 'T08:0' + ((ui % 8)) + ':00'
      });
      if (day % 2 === 0) {
        demoWorkouts.push({ id: 'wo_' + u.id + '_' + day, userId: u.id, date: demoDate(day), type: ['跑步','健身','步行','球类'][(ui + day) % 4], minutes: 20 + ((ui + day) % 5) * 10, steps: 4000 + ((ui + day) % 6) * 1000, calories: 120 + ((ui + day) % 5) * 40, note: '课后运动', createdAt: demoDate(day) + 'T18:30:00' });
      }
      if (day % 2 === 0) {
        demoMeals.push({ id: 'meal_' + u.id + '_' + day, userId: u.id, date: demoDate(day), breakfast: ['食堂包子+豆浆','面包+牛奶','面条'][(ui + day) % 3], lunch: ['食堂套餐','盖饭','自选菜'][(ui + day) % 3], dinner: ['清淡饮食','食堂套餐','水果+粥'][(ui + day) % 3], createdAt: demoDate(day) + 'T12:00:00' });
      }
    }
  });
  return {
    users: demoUsers,
    records: demoRecords,
    leaves: [],
    meals: demoMeals,
    workouts: demoWorkouts,
    bookmarks: [],
    contacts: [],
    resetRequests: [],
    pets: {},
    courses: DEFAULT_COURSES,
    notice: { title: '校园健康打卡提醒', body: '同学们好！每天 8:00 前完成健康打卡，早八课程请提前 10 分钟到教室。如有发热、咳嗽等症状，请及时在打卡中报备并告知辅导员。', time: '' }
  };
}
function loadDB() {
  try {
    const ver = +(localStorage.getItem(DB_VERSION_KEY) || 0);
    const raw = localStorage.getItem(DB_KEY);
    if (!raw || ver < DB_VERSION) {
      const d = defaultDB();
      localStorage.setItem(DB_KEY, JSON.stringify(d));
      localStorage.setItem(DB_VERSION_KEY, String(DB_VERSION));
      return d;
    }
    const d = JSON.parse(raw);
    if (!d.meals) d.meals = [];
    if (!d.workouts) d.workouts = [];
    if (!d.bookmarks) d.bookmarks = [];
    if (!d.contacts) d.contacts = [];
    if (!d.resetRequests) d.resetRequests = [];
    if (!d.pets) d.pets = {};
    if (!d.leaves) d.leaves = [];
    if (!d.courses) d.courses = DEFAULT_COURSES;
    let migrated = false;
    (d.users || []).forEach(u => {
      if (!u.className && u.dept) { u.className = u.dept; migrated = true; }
      if (!u.studentId && u.username) { u.studentId = u.username; migrated = true; }
    });
    if (migrated) localStorage.setItem(DB_KEY, JSON.stringify(d));
    return d;
  } catch (e) { return defaultDB(); }
}
// Only core rows are synchronized. Old browser-only records are not silently uploaded.
let coreBaseline = null;
let saving = false;
function applyCore(core) {
  db.users = core.users;
  punchStore.initialize(core.records);
  db.records = punchStore.records;
  db.notice = core.notice;
  // Extension modules now use the same API data source on both PC and mobile.
  for (const key of ['meals','workouts','leaves','bookmarks','contacts','resetRequests','pets','courses']) db[key] = core[key] ?? (key === 'pets' ? {} : []);
  coreBaseline = clone(core);
}
function coreSnapshot() {
  return clone({users:db.users,records:db.records,notice:db.notice,meals:db.meals,workouts:db.workouts,leaves:db.leaves,bookmarks:db.bookmarks,contacts:db.contacts,resetRequests:db.resetRequests,pets:db.pets,courses:db.courses});
}
function setBusy(active) {
  saving = active;
  const root = document.getElementById('app');
  if (root) root.inert = active;
  document.getElementById('health-network-busy')?.remove();
  if (active) {
    const el=document.createElement('div'); el.id='health-network-busy'; el.setAttribute('role','status');
    el.style.cssText='position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:99999;background:#fff;color:#333;padding:10px 18px;border-radius:8px;box-shadow:0 2px 12px #0003';
    el.textContent='正在同步数据…'; document.body.append(el);
  }
}
async function refreshCore() {
  if (flaskMode) {
    if (!getAccessToken()) { applyCore(emptyCore()); return; }
    applyCore(await readAuthorizedCore(request));
    return;
  }
  let core = await readCore(request);
  if (localStorage.getItem(EXTENSION_MIGRATION_KEY) !== 'done') {
    // Migrate old local extension records once, without overwriting any server collection that already has data.
    await migrateLegacyExtensions(request, db, core);
    localStorage.setItem(EXTENSION_MIGRATION_KEY, 'done');
    core = await readCore(request);
  }
  applyCore(core);
}
async function refreshForAction() {
  if (saving) return false;
  setBusy(true);
  try { await refreshCore(); return true; } catch(e) { toast('无法连接数据服务：'+e.message,'error'); return false; } finally { setBusy(false); }
}
async function saveDB(db) {
  if (saving || !coreBaseline) return false;
  const before = clone(coreBaseline), after = coreSnapshot();
  setBusy(true);
  try {
    if (flaskMode) {
      await writeAuthorizedCore(request,before,after,currentUser());
      await refreshCore();
      return true;
    }
    await writeCore(request,before,after);
    await refreshCore();
    const previousLocal = localStorage.getItem(DB_KEY);
    if (previousLocal && !localStorage.getItem(DB_KEY+'_pre_stage04_backup')) localStorage.setItem(DB_KEY+'_pre_stage04_backup',previousLocal);
    // Keep only browser-specific preferences locally; business records are authoritative on the API.
    const localOnly = { ...db, users:[], records:[], notice:{title:'',body:''}, meals:[], workouts:[], leaves:[], bookmarks:[], contacts:[], resetRequests:[], pets:{}, courses:[] };
    localStorage.setItem(DB_KEY, JSON.stringify(localOnly));
    return true;
  } catch (e) {
    // A multi-row operation can partially succeed; re-read the server before retry.
    try { await refreshCore(); } catch { applyCore(before); }
    toast('同步失败：'+e.message+'。请检查服务后重试。','error');
    render(); return false;
  } finally { setBusy(false); }
}
function getSession() {
  try {
    const legacy = flaskMode ? null : localStorage.getItem(SESSION_KEY);
    if (legacy) { localStorage.removeItem(SESSION_KEY); sessionStorage.setItem(SESSION_KEY, legacy); }
    return JSON.parse(sessionStorage.getItem(SESSION_KEY));
  } catch (e) { return null; }
}
function setSession(s) { sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)); }
function clearSession() { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY); }

let db = flaskMode ? emptyCore() : loadDB();
const SEARCH_HISTORY_KEY = 'campus_search_history_v1';
function loadSearchHistory() { try { return JSON.parse(localStorage.getItem(SEARCH_HISTORY_KEY)) || []; } catch (e) { return []; } }
function saveSearchHistory(list) { localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(list.slice(0, 8))); }
const HOT_SEARCHES = ['健康', '体温', '睡眠', '感冒', '跑步', '焦虑', '打卡'];
const SEARCH_SYNONYMS = {
  '体温': ['体温', 'temperature', '发烧', '发热', '37.3'], '发烧': ['发烧', '发热', '体温', 'temperature'],
  '健康': ['健康', 'health', '正常'], '异常': ['异常', '不适', '发烧', '咳嗽'],
  '睡眠': ['睡眠', 'sleep', '熬夜', '作息', '睡觉'], '熬夜': ['熬夜', '睡眠', '作息'],
  '运动': ['运动', '跑步', '锻炼', '健身', 'exercise'], '跑步': ['跑步', '运动', 'exercise'],
  '心情': ['心情', '情绪', '焦虑', '低落', 'mood'], '焦虑': ['焦虑', '心情', '情绪', '压力'],
  '咳嗽': ['咳嗽', '感冒', '流感'], '感冒': ['感冒', '咳嗽', '流感'],
  '饮食': ['饮食', '食堂', '吃饭', '营养'], '喝水': ['喝水', '饮水', '水']
};
const pinia = createPinia();
pinia.use(persistedstate);
const state = useLegacySession(pinia);
const previousSession = getSession();
state.$patch({ ...{ session: getSession(), page: 'checkin', authMode: 'login', profileTab: 'records', noticeDraft: null, dashTab: 'overview', metric: 'streak', searchKeyword: '', searchTab: 'all', searchHistory: loadSearchHistory(), recordFilter: { health: 'all', month: 'all' }, deptFilter: 'all', knowledgeCat: '全部', knowledgeSearch: '', petTab: 'hat' }, session: previousSession });
const punchStore = useLegacyPunch(pinia);
punchStore.initialize(db.records);
db.records = punchStore.records;
const router = createRouter({ history: createWebHashHistory(), routes });
let routingReady = false;
function routePath() {
  const u = currentUser();
  if (!u) return '/login';
  if (u.role !== 'admin' && u.mustChangePassword) return '/change-password';
  if (router.currentRoute.value.meta.detail) return router.currentRoute.value.path;
  return allowedPath(pathFor(state.page, state.profileTab), u);
}
router.beforeEach(async to => {
  if (routingReady && !saving && currentUser()) await refreshForAction();
  const path = allowedPath(to.path, currentUser());
  return path === to.path ? true : path;
});
router.afterEach((to, from, failure) => {
  if (failure || !routingReady) return;
  closeModal();
  recordDialog.value = null;
  applyRoute(to);
  render();
  if (to.meta.detail) populateRecordDialog(to.params.id);
});
function applyRoute(to) {
  if (to.meta.detail) {
    const u = currentUser();
    const back = typeof to.query.back === 'string' ? to.query.back : '';
    const fallback = u?.role === 'admin' ? '/admin/summary' : '/records';
    const resolved = router.resolve(back && !back.startsWith('/record/') && allowedPath(back,u) === back ? back : fallback);
    state.selectPage(resolved.meta.page || (u?.role === 'admin' ? 'summary' : 'records'));
    if (resolved.meta.tab) state.profileTab = resolved.meta.tab;
    return;
  }
  if (to.meta.page) state.selectPage(to.meta.page);
  if (to.meta.tab) state.profileTab = to.meta.tab;
}
function navigate(path) {
  if (router.currentRoute.value.path === path) { render(); return; }
  router.push(path).catch(e => { console.error(e); toast('页面切换失败，请重试', 'error'); });
}

const pageHtml = ref('');
const recordDialog = ref(null);
const recordDate = ref(today());
let dateTimer;
const currentStreak = computed(() => { recordDate.value; const u = currentUser(); return u ? streakDays(u.id) : 0; });
watch(recordDate, () => { if (routingReady) render(); });
const toasts = ref([]);
const nearTips = ref([]);
let tipSeq = 0;

const aiOpen = ref(false);
const aiInput = ref('');
const aiMessages = ref([
  { role: 'ai', text: '你好！我是校园健康 AI 助手。可以问我感冒发烧、熬夜作息、考试焦虑、饮食运动等健康问题。\n我的建议仅供校园健康参考，不能替代医生诊断。' }
]);
const aiPos = ref((() => { try { return JSON.parse(localStorage.getItem(AI_POS_KEY)); } catch (e) { return null; } })());
let aiDrag = null;
let aiDragSuppressed = false;

/* ============ 工具函数 ============ */
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function dateStr(d) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
function fmtDateTime(iso) {
  const d = new Date(iso);
  return `${dateStr(d)} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
}
function escapeHtml(s = '') {
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function currentUser() { return state.session ? db.users.find(u => u.id === state.session.userId) : null; }
function requireAdmin(action = '此操作') { if (isAdminUser(currentUser())) return true; toast(`${action}仅限辅导员操作`, 'error'); return false; }
function requireStudent(action = '此操作') { if (isStudentUser(currentUser())) return true; toast(`${action}仅限学生操作`, 'error'); return false; }
function toast(msg, type = '') {
  const id = ++tipSeq;
  toasts.value.push({ id, msg, type });
  setTimeout(() => { toasts.value = toasts.value.filter(t => t.id !== id); }, 2800);
}
function showTipNear(anchor, msg, type = 'error') {
  if (!anchor || typeof anchor.getBoundingClientRect !== 'function') { toast(msg, type); return; }
  const probe = document.createElement('div');
  probe.className = `near-tip ${type}`;
  probe.style.visibility = 'hidden';
  probe.textContent = msg;
  document.body.appendChild(probe);
  const w = probe.offsetWidth;
  const h = probe.offsetHeight;
  probe.remove();
  const rect = anchor.getBoundingClientRect();
  const gap = 10;
  let top = rect.bottom + gap;
  let above = false;
  if (top + h > window.innerHeight - 8) { top = rect.top - h - gap; above = true; }
  if (top < 8) { top = 8; above = false; }
  let left = rect.left + rect.width / 2 - w / 2;
  left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
  const id = ++tipSeq;
  nearTips.value.push({ id, msg, above, fading: false, style: { left: `${left}px`, top: `${top}px` } });
  setTimeout(() => {
    const tip = nearTips.value.find(t => t.id === id);
    if (tip) tip.fading = true;
    setTimeout(() => { nearTips.value = nearTips.value.filter(t => t.id !== id); }, 150);
  }, 1200);
}
function go(page) { navigate(pathFor(page, state.profileTab)); }
function goHome() { go(currentUser().role === 'admin' ? 'summary' : 'checkin'); }
function toggleWidget() {
  document.body.classList.toggle('widget-hidden');
  const hidden = document.body.classList.contains('widget-hidden');
  const btn = document.querySelector('.top-actions .widget-toggle');
  if (btn) {
    btn.title = hidden ? '打开数据面板' : '收起数据面板';
    btn.textContent = hidden ? '▣ 数据面板' : '▣ 收起面板';
  }
}
function switchDashTab(tab) { state.dashTab = tab; render(); }
function setFieldError(id, msg) {
  const input = document.getElementById(id);
  const err = document.getElementById('err-' + id);
  if (input) { input.classList.add('invalid'); input.setAttribute('aria-invalid', 'true'); }
  if (err) { err.textContent = msg; err.classList.add('show'); }
}
function clearFieldError(id) {
  const input = document.getElementById(id);
  const err = document.getElementById('err-' + id);
  if (input) { input.classList.remove('invalid'); input.removeAttribute('aria-invalid'); }
  if (err) { err.textContent = ''; err.classList.remove('show'); }
}
function focusCheckinForm() { go('checkinForm'); }

function showModal(title, bodyHtml) {
  closeModal();
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'app-modal';
  overlay.innerHTML = `<div class="modal-card">
    <div class="modal-head"><h3>${title}</h3><button class="modal-close" onclick="closeModal()" title="关闭">✕</button></div>
    <div class="modal-body">${bodyHtml}</div>
  </div>`;
  overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });
  document.body.appendChild(overlay);
}
function closeModal() {
  const el = document.getElementById('app-modal');
  if (el) el.remove();
}
function dismissToast(id) { toasts.value = toasts.value.filter(t => t.id !== id); }
function permittedRecord(id) {
  const u = currentUser();
  const record = db.records.find(r => String(r.id) === String(id));
  return canReadRecord(record, u) ? record : null;
}
function showRecordDetail(id) {
  if (!permittedRecord(id)) { toast('记录不存在或无权访问', 'error'); return; }
  const route = router.currentRoute.value;
  const back = route.meta.detail ? route.query.back : route.path;
  router.push({path:'/record/' + encodeURIComponent(id),query:{back:back || '/records'}}).catch(e => {console.error(e); toast('详情打开失败','error');});
}
function closeRecordDetail() {
  const u = currentUser();
  const back = router.currentRoute.value.query.back;
  const fallback = u?.role === 'admin' ? '/admin/summary' : '/records';
  navigate(typeof back === 'string' && !back.startsWith('/record/') && allowedPath(back,u) === back ? back : fallback);
}
function openAllRecords() { go(currentUser()?.role === 'admin' ? 'export' : 'records'); }
function populateRecordDialog(id) {
  const r = permittedRecord(id);
  if (!r) { toast('记录不存在或无权访问','error'); closeRecordDetail(); return; }
  const u = db.users.find(x => x.id === r.userId);
  const abnormal = r.temperature > 37.3 || r.health !== '健康';
  recordDialog.value = {items:[
    {label:'打卡人',value:(u?.name || '-') + ' · ' + (u?.className || '-')},
    {label:'打卡日期',value:r.date}, {label:'体温',value:r.temperature + ' ℃',badge:abnormal?'异常':'正常'},
    {label:'健康状况',value:r.health}, {label:'昨晚睡眠',value:r.sleep || '未填写'},
    {label:'今日运动',value:r.exercise ? r.exercise+' 分钟':'未填写'},
    {label:'今日饮水',value:r.water ? r.water+' 杯':'未填写'}, {label:'心情状态',value:r.mood || '未填写'},
    {label:'症状上报',value:r.symptoms?.length?r.symptoms.join('、'):'无症状',full:true},
    {label:'备注',value:r.remark || '无',full:true}, {label:'提交时间',value:fmtDateTime(r.createdAt),full:true}
  ]};
}
function showUserDetail(userId) {
  if (!requireAdmin('查看学生档案')) return;
  const u = db.users.find(x => x.id === userId);
  if (!u) return;
  const recs = db.records.filter(r => r.userId === userId).sort((a,b) => b.date.localeCompare(a.date));
  const latest = recs[0];
  showModal(`${escapeHtml(u.name)} · 打卡档案`, `
    <div class="info-grid" style="margin-top:0;">
      <div class="info-item"><div class="info-label">班级</div><div class="info-value">${escapeHtml(u.className)}</div></div>
      <div class="info-item"><div class="info-label">手机号</div><div class="info-value">${escapeHtml(u.phone)}</div></div>
      <div class="info-item"><div class="info-label">累计打卡</div><div class="info-value">${recs.length} 次</div></div>
      <div class="info-item"><div class="info-label">连续打卡</div><div class="info-value" style="color:var(--asparagus-dark)">${streakDays(userId)} 天</div></div>
      <div class="info-item" style="grid-column:1/-1;"><div class="info-label">最新状态</div><div class="info-value">${latest ? `${latest.date} · ${latest.temperature} ℃ · ${escapeHtml(latest.health)}` : '暂无打卡记录'}</div></div>
    </div>
    <div class="panel-sub" style="margin:18px 0 8px;">最近记录</div>
    <div class="table-wrap"><table><thead><tr><th>日期</th><th>体温</th><th>健康状况</th><th>备注</th></tr></thead><tbody>
      ${recs.slice(0,5).map(r => `<tr class="clickable-row" onclick="closeModal();showRecordDetail('${r.id}')"><td>${r.date}</td><td>${r.temperature} ℃</td><td>${escapeHtml(r.health)}</td><td>${escapeHtml(r.remark || '-')}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">暂无记录</td></tr>'}
    </tbody></table></div>
    <div class="form-actions"><button class="btn btn-primary" onclick="closeModal();go('export')">前往数据导出</button><button class="btn btn-outline" onclick="closeModal()">关闭</button></div>`);
}
function showDateDetail(date) {
  const u = currentUser();
  if (u.role === 'admin') {
    const dayRecs = db.records.filter(r => r.date === date).sort((a,b) => b.createdAt.localeCompare(a.createdAt));
    showModal(`${date} · 全员打卡`, `
      <div class="table-wrap"><table><thead><tr><th>姓名</th><th>班级</th><th>体温</th><th>健康状况</th></tr></thead><tbody>
      ${dayRecs.map(r => {
        const ru = db.users.find(x => x.id === r.userId);
        return `<tr class="clickable-row" onclick="closeModal();showRecordDetail('${r.id}')"><td>${escapeHtml(ru ? ru.name : '-')}</td><td>${escapeHtml(ru ? ru.className : '-')}</td><td>${r.temperature} ℃</td><td>${escapeHtml(r.health)}</td></tr>`;
      }).join('') || '<tr><td colspan="4" class="empty">当天暂无打卡记录</td></tr>'}
      </tbody></table></div>
      <div class="form-actions"><button class="btn btn-primary" onclick="closeModal();go('summary')">查看管理汇总</button><button class="btn btn-outline" onclick="closeModal()">关闭</button></div>`);
    return;
  }
  const r = db.records.find(x => x.userId === u.id && x.date === date);
  if (r) { showRecordDetail(r.id); return; }
  showModal(`${date} 打卡记录`, `
    <div class="empty" style="padding:24px 0;">该日期暂无打卡记录</div>
    <div class="form-actions"><button class="btn btn-green" onclick="closeModal();focusCheckinForm()">去打卡</button><button class="btn btn-outline" onclick="closeModal()">关闭</button></div>`);
}
function showNoticeDetail() {
  const n = db.notice;
  showModal(n.title || '打卡提醒', `
    <div class="notice-body" style="padding:6px 0;">${escapeHtml(n.body || '暂无公告内容')}</div>
    ${n.time ? `<div class="notice-time">发布于 ${fmtDateTime(n.time)}</div>` : ''}
    <div class="form-actions">
      ${currentUser().role === 'admin' ? '<button class="btn btn-primary" onclick="closeModal();go(\'notice\')">编辑公告</button>' : ''}
      <button class="btn btn-outline" onclick="closeModal()">关闭</button>
    </div>`);
}
function closeMenu() {
  const m = document.getElementById('top-menu');
  if (m) m.remove();
}
function toggleMenu() {
  const exist = document.getElementById('top-menu');
  if (exist) { exist.remove(); return; }
  const u = currentUser();
  const nav = NAV[u.role === 'admin' ? 'admin' : 'user'];
  const menu = document.createElement('div');
  menu.id = 'top-menu';
  menu.className = 'top-menu';
  const extras = u.role === 'admin'
    ? [{ id: 'knowledge', icon: '📚', pill: '健康知识' }, { id: 'leaveReview', icon: '✅', pill: '请假审批' }, { id: 'profile', icon: '👤', pill: '个人中心' }]
    : [{ id: 'records', icon: '☰', pill: '打卡记录' }, { id: 'meals', icon: '🍽️', pill: '饮食记录' }, { id: 'courses', icon: '📚', pill: '今日课程' }, { id: 'leaves', icon: '📝', pill: '请假申请' }, { id: 'profile', icon: '👤', pill: '个人中心' }];
  menu.innerHTML = [...nav, ...extras].map(n => `<button onclick="go('${n.id}')"><span>${n.icon}</span>${n.pill}</button>`).join('')
    + `<div class="top-menu-sep"></div>
       <button onclick="toggleWidget();closeMenu()"><span>▣</span>${document.body.classList.contains('widget-hidden') ? '显示数据面板' : '收起数据面板'}</button>
       <button onclick="go('search')"><span>⌕</span>智能搜索</button>
       <button onclick="logout()"><span>⏻</span>退出登录</button>`;
  document.body.appendChild(menu);
}
function doSearch() {
  const input = document.getElementById('global-search');
  state.searchKeyword = input ? input.value.trim() : '';
  state.searchTab = 'all';
  pushSearchHistory(state.searchKeyword);
  go('search');
}
function toggleMetricMenu() {
  const el = document.getElementById('metric-menu');
  if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
}
function switchMetric(metric) { state.metric = metric; render(); }

/* ============ 业务计算（含 E6 连续天数） ============ */
function myRecords() {
  const u = currentUser();
  return u ? db.records.filter(r => r.userId === u.id).sort((a,b) => b.date.localeCompare(a.date)) : [];
}
function todayRecord(userId) { return db.records.find(r => r.userId === userId && r.date === today()); }
function streakDays(userId) {
  const dates = new Set(db.records.filter(r => r.userId === userId).map(r => r.date));
  let count = 0;
  const d = new Date();
  if (!dates.has(today())) d.setDate(d.getDate() - 1);
  while (dates.has(dateStr(d))) { count++; d.setDate(d.getDate() - 1); }
  return count;
}
function rangeRate(userId, days) {
  const dates = new Set(db.records.filter(r => r.userId === userId).map(r => r.date));
  let done = 0;
  const d = new Date();
  for (let i = 0; i < days; i++) {
    if (dates.has(dateStr(d))) done++;
    d.setDate(d.getDate() - 1);
  }
  return { done, total: days, pct: Math.round(done / days * 100) };
}
function summaryRows() {
  return db.users.filter(u => u.role !== 'admin').map(u => {
    const latest = db.records.filter(r => r.userId === u.id).sort((a,b) => b.date.localeCompare(a.date))[0];
    return { user: u, latest, doneToday: !!todayRecord(u.id), streak: streakDays(u.id) };
  });
}

/* ============ F1 登录 + 守卫 ============ */
function validStudentNo(v) { return /^202[34]\d{4}$/.test(String(v || '').trim()); }
function validPhone(v) { return /^1\d{10}$/.test(String(v || '').replace(/[\s\-]/g, '')); }
function normalizePhone(v) { return String(v || '').replace(/[\s\-]/g, ''); }
function setFieldHint(id, text, type = 'info') {
  const el = document.getElementById('hint-' + id);
  if (!el) return;
  el.textContent = text;
  el.className = `field-hint ${type}`;
}
function passwordStrength(pw) {
  if (!pw) return { ok: false, type: 'info', text: '密码需至少 6 位，且包含字母和数字' };
  if (/\s/.test(pw)) return { ok: false, type: 'error', text: '密码不能包含空格' };
  if (flaskMode && (pw.length < 8 || pw.length > 128)) return {ok:false,type:"error",text:"真实模式密码需8–128位"};
  if (pw.length < 6) return { ok: false, type: 'warn', text: `还差 ${6 - pw.length} 位达到最小长度` };
  if (!/[a-zA-Z]/.test(pw)) return { ok: false, type: 'warn', text: '密码需包含字母' };
  if (!/[0-9]/.test(pw)) return { ok: false, type: 'warn', text: '密码需包含数字' };
  return { ok: true, type: 'ok', text: '密码格式符合要求' };
}
function checkRegField(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const v = el.value.trim();
  if (id === 'regStudentId') {
    if (!v) return setFieldHint(id, '学号为 8 位数字，须以 2023 或 2024 开头', 'info');
    if (!validStudentNo(v)) return setFieldHint(id, '学号需为 8 位数字，且以 2023 或 2024 开头', 'warn');
    if (db.users.some(u => u.username === v || u.studentId === v)) return setFieldHint(id, '该学号已被注册，可前往登录页找回密码', 'error');
    return setFieldHint(id, '学号可用', 'ok');
  }
  if (id === 'regName') return setFieldHint(id, v ? '姓名将显示在打卡记录中' : '请填写真实姓名', v ? 'info' : 'warn');
  if (id === 'regClass') return setFieldHint(id, v ? '用于班级健康统计' : '请填写所在班级', v ? 'info' : 'warn');
  if (id === 'regPhone') {
    if (!v) return setFieldHint(id, '手机号用于找回密码，请如实填写', 'info');
    if (!validPhone(v)) return setFieldHint(id, '手机号需为 11 位数字，且以 1 开头', 'warn');
    return setFieldHint(id, '手机号格式正确', 'ok');
  }
  if (id === 'regPassword') {
    const r = passwordStrength(el.value);
    return setFieldHint(id, r.text, r.type);
  }
  if (id === 'regPassword2') {
    const p = document.getElementById('regPassword');
    if (!v) return setFieldHint(id, '请再次输入密码', 'info');
    if (p && el.value !== p.value) return setFieldHint(id, '两次输入的密码不一致', 'error');
    return setFieldHint(id, '两次密码一致', 'ok');
  }
}
function checkForgotField(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const v = el.value.trim();
  if (id === 'forgotStudentId') {
    if (!v) return setFieldHint(id, '请输入 8 位学号', 'info');
    if (!validStudentNo(v)) return setFieldHint(id, '学号需以 2023 或 2024 开头，共 8 位', 'warn');
    return setFieldHint(id, '只需学号即可提交申请', 'ok');
  }
  if (id === 'forgotPhone') return setFieldHint(id, v ? '填写手机号可加快核实，不影响提交' : '手机号可留空', 'info');
  if (id === 'forgotNewPassword') {
    const r = passwordStrength(el.value);
    return setFieldHint(id, r.text, r.type);
  }
  if (id === 'forgotNewPassword2') {
    const p = document.getElementById('forgotNewPassword');
    if (!v) return setFieldHint(id, '请再次输入新密码', 'info');
    if (p && el.value !== p.value) return setFieldHint(id, '两次输入的新密码不一致', 'error');
    return setFieldHint(id, '两次密码一致', 'ok');
  }
}
function showAuth(mode) {

  state.authMode = mode;
  render();
}
function renderLogin() {
  const isRegister = state.authMode === 'register';
  const isForgot = state.authMode === 'forgot';
  const isStatus = state.authMode === 'resetStatus';
  const isLogin = !isRegister && !isForgot && !isStatus;
  const switchHtml = `
    <div class="auth-switch">
      <button type="button" class="auth-tab ${isLogin ? 'active' : ''}" onclick="showAuth('login')">登录</button>
      <button type="button" class="auth-tab ${isRegister ? 'active' : ''}" onclick="showAuth('register')">注册</button>
    </div>`;
  const loginHtml = `
    <form id="login-form" novalidate>
      <div class="form-group" style="margin-bottom:16px;">
        <label class="form-label" for="username">账号</label>
        <input class="input" id="username" placeholder="请输入学号或辅导员账号" autocomplete="username" />
        <div class="field-error" id="err-username"></div>
      </div>
      <div class="form-group">
        <label class="form-label" for="password">密码</label>
        <input class="input" id="password" type="password" placeholder="请输入密码" autocomplete="current-password" />
        <div class="field-error" id="err-password"></div>
      </div>
      <div class="auth-links">
        <button type="button" class="link-btn" onclick="showAuth('forgot')">忘记密码？</button>
        <button type="button" class="link-btn" onclick="showAuth('resetStatus')">进度查询</button>
      </div>
      <div id="login-error" class="login-error"></div>
      <button type="submit" class="btn btn-primary" style="width:100%;padding:12px;">登 录</button>
    </form>
    <div class="login-tip">
      ${flaskMode ? '<strong>真实后端 · 数据同步</strong><br/>学生：student01　管理员：admin01<br/>使用数据库中设置的密码登录。' : '<strong>演示账号</strong><br/>学生：20230001 / 123456（计算机2301班）<br/>学生：20230002 / 123456　20230003 / 123456<br/>辅导员：counselor / admin123'}
    </div>`;
  const registerHtml = `
    <form id="register-form" novalidate>
      <input type="text" name="username" autocomplete="username" style="display:none" />
      <div class="form-grid">
        <div class="form-group">
          <label class="form-label" for="regStudentId">学号</label>
          <input class="input" id="regStudentId" placeholder="作为登录账号" autocomplete="username" />
          <div class="field-error" id="err-regStudentId"></div>
          <div class="field-hint info" id="hint-regStudentId">学号为 8 位数字，须以 2023 或 2024 开头</div>
        </div>
        <div class="form-group">
          <label class="form-label" for="regName">姓名</label>
          <input class="input" id="regName" placeholder="请输入姓名" />
          <div class="field-error" id="err-regName"></div>
          <div class="field-hint info" id="hint-regName">请填写真实姓名</div>
        </div>
        <div class="form-group">
          <label class="form-label" for="regClass">班级</label>
          <input class="input" id="regClass" placeholder="如：计算机2301班" />
          <div class="field-error" id="err-regClass"></div>
          <div class="field-hint info" id="hint-regClass">用于班级健康统计</div>
        </div>
        <div class="form-group">
          <label class="form-label" for="regDorm">宿舍</label>
          <input class="input" id="regDorm" placeholder="如：3栋502" />
          <div class="field-hint info">辅导员联系时会用到</div>
        </div>
        <div class="form-group">
          <label class="form-label" for="regPhone">手机号</label>
          <input class="input" id="regPhone" placeholder="用于找回密码" autocomplete="tel" />
          <div class="field-error" id="err-regPhone"></div>
          <div class="field-hint info" id="hint-regPhone">手机号用于找回密码，请如实填写</div>
        </div>
        <div class="form-group">
          <label class="form-label" for="regPassword">密码</label>
          <input class="input" id="regPassword" type="password" placeholder="${flaskMode ? '至少8位，含字母和数字' : '至少 6 位，含字母和数字'}" autocomplete="new-password" />
          <div class="field-error" id="err-regPassword"></div>
          <div class="field-hint info" id="hint-regPassword">${flaskMode ? "密码需至少8位，且包含字母和数字" : "密码需至少 6 位，且包含字母和数字"}</div>
        </div>
        <div class="form-group">
          <label class="form-label" for="regPassword2">确认密码</label>
          <input class="input" id="regPassword2" type="password" placeholder="再次输入密码" autocomplete="new-password" />
          <div class="field-error" id="err-regPassword2"></div>
          <div class="field-hint info" id="hint-regPassword2">请再次输入密码</div>
        </div>
      </div>
      <div class="register-notice">请确认信息真实有效，手机号将用于找回密码；注册即表示同意校园健康数据用于健康管理。</div>
      <div id="register-error" class="login-error"></div>
      <button type="submit" class="btn btn-primary" style="width:100%;padding:12px;">注 册</button>
    </form>
    <div class="login-tip">已有账号？<button type="button" class="link-btn" onclick="showAuth('login')">立即登录</button></div>`;
  const forgotHtml = `
    <div class="forgot-notice">${flaskMode ? '输入账号和注册手机号，保存返回的查询码。辅导员需人工核实身份。' : '输入学号即可提交重置申请；手机号可选，填了能帮助辅导员更快核实身份。提交后辅导员端会收到提醒。'}</div>
    <form id="forgot-form" novalidate>
      <div class="form-group">
        <label class="form-label" for="forgotStudentId">学号</label>
        <input class="input" id="forgotStudentId" placeholder="请输入注册学号" autocomplete="username" />
        <div class="field-error" id="err-forgotStudentId"></div>
        <div class="field-hint info" id="hint-forgotStudentId">请输入 8 位学号，以 2023 或 2024 开头</div>
      </div>
      <div class="form-group">
        <label class="form-label" for="forgotPhone">${flaskMode ? "注册手机号（必填）" : "手机号（选填）"}</label>
        <input class="input" id="forgotPhone" placeholder="${flaskMode ? '请输入注册手机号' : '忘记可留空'}" autocomplete="tel" />
        <div class="field-error" id="err-forgotPhone"></div>
        <div class="field-hint info" id="hint-forgotPhone">${flaskMode ? '未设置手机号请联系辅导员' : '填写注册手机号可加快核实，不填也能提交'}</div>
      </div>
      <div class="form-group">
        <label class="form-label" for="forgotReason">申请说明（选填）</label>
        <textarea class="input" id="forgotReason" rows="3" placeholder="如：忘记密码，无法登录打卡"></textarea>
        <div class="field-hint info">辅导员会在处理时看到此说明</div>
      </div>
      <div id="forgot-error" class="login-error"></div>
      <button type="submit" class="btn btn-primary" style="width:100%;padding:12px;">提交重置申请</button>
    </form>
    <div class="login-tip">提交后可在「进度查询」查看处理结果。<button type="button" class="link-btn" onclick="showAuth('resetStatus')">查询进度</button>　<button type="button" class="link-btn" onclick="showAuth('login')">返回登录</button></div>`;
  const resetStatusHtml = `
    <div class="forgot-notice">${flaskMode ? '在下方查询码输入框填写申请返回的查询码；密码仅由辅导员核实身份后转交。' : '输入学号即可查看密码重置申请的处理结果；如需查看临时密码，请填写注册手机号验证身份。'}</div>
    <form id="reset-status-form" novalidate>
      <input type="text" name="username" autocomplete="username" style="display:none" />
      <div class="form-group">
        <label class="form-label" for="statusStudentId">学号</label>
        <input class="input" id="statusStudentId" placeholder="请输入 8 位学号" autocomplete="username" />
        <div class="field-error" id="err-statusStudentId"></div>
        <div class="field-hint info">须以 2023 或 2024 开头</div>
      </div>
      <div class="form-group">
        <label class="form-label" for="statusPhone">${flaskMode ? "查询码" : "手机号（选填）"}</label>
        <input class="input" id="statusPhone" placeholder="${flaskMode ? '请输入查询码' : '填写后可查看临时密码'}" autocomplete="tel" />
        <div class="field-hint info">${flaskMode ? '查询码仅用于查看状态，不会显示密码' : '仅用于验证身份，不会修改任何信息'}</div>
      </div>
      <button type="submit" class="btn btn-primary" style="width:100%;padding:12px;">查询进度</button>
    </form>
    <div id="reset-status-result" class="reset-status-result"></div>
    <div class="login-tip">还没有申请？<button type="button" class="link-btn" onclick="showAuth('forgot')">提交重置申请</button>　<button type="button" class="link-btn" onclick="showAuth('login')">返回登录</button></div>`;
  pageHtml.value = `
    <div class="login-page">
      <div class="login-card ${isLogin ? '' : 'register-card'}">
        <div class="login-logo">
          <div class="brand-mark green">✚</div>
          <h1>校园健康打卡</h1>
          <p>面向大学生的每日健康上报与校园生活管理</p>
        </div>
        ${switchHtml}
        ${isLogin ? loginHtml : isRegister ? registerHtml : isForgot ? forgotHtml : resetStatusHtml}
      </div>
    </div>`;
  nextTick(() => {
    if (isLogin && document.getElementById('login-form')) {
      document.getElementById('login-form').addEventListener('submit', async e => {
        e.preventDefault();
        const username = document.getElementById('username').value.trim();
        const password = document.getElementById('password').value;
        clearFieldError('username');
        clearFieldError('password');
        if (!username) { setFieldError('username', '请输入账号'); document.getElementById('username').focus(); return; }
        if (!password) { setFieldError('password', '请输入密码'); document.getElementById('password').focus(); return; }
        let user;
        if (flaskMode) {
          if (saving) return;
          setBusy(true);
          try {
            const result = await request.post('/auth/login', { username, password });
            if (!result?.accessToken || !result?.user?.id) throw new Error('登录响应格式错误');
            setAccessToken(result.accessToken);
            await refreshCore();
            user = db.users.find(u => u.id === result.user.id);
            if (!user) throw new Error('无法读取当前用户');
          } catch (err) {
            setAccessToken(null); clearSession(); state.setSession(null); applyCore(emptyCore());
            document.getElementById('login-error').textContent = err.message;
            return;
          } finally { setBusy(false); }
        } else {
          if (!await refreshForAction()) return;
          user = db.users.find(u => u.username === username && u.password === password);
        }
        if (!user) { document.getElementById('login-error').textContent = '账号或密码错误，请重试'; return; }
        setSession({ userId: user.id, loginAt: new Date().toISOString() });
        state.setSession(getSession());
        state.page = user.role === 'admin' ? 'summary' : 'checkin';
        state.authMode = 'login';
        toast(`欢迎回来，${user.name}`, 'success');
        render();
      });
      ['username', 'password'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('input', () => clearFieldError(id));
      });
      return;
    }
    if (isRegister && document.getElementById('register-form')) {
      document.getElementById('register-form').addEventListener('submit', async e => {
        e.preventDefault();
        const val = id => document.getElementById(id).value.trim();
        const studentId = val('regStudentId');
        const name = val('regName');
        const className = val('regClass');
        const dormitory = val('regDorm');
        const phone = val('regPhone');
        const password = document.getElementById('regPassword').value;
        const password2 = document.getElementById('regPassword2').value;
        ['regStudentId', 'regName', 'regClass', 'regPhone', 'regPassword', 'regPassword2'].forEach(clearFieldError);
        if (!studentId) { setFieldError('regStudentId', '请输入学号'); return; }
        if (!validStudentNo(studentId)) { setFieldError('regStudentId', '学号需为 8 位数字，且以 2023 或 2024 开头'); checkRegField('regStudentId'); return; }
        if (!flaskMode && !await refreshForAction()) return;
        if (db.users.some(u => u.username === studentId || u.studentId === studentId)) { setFieldError('regStudentId', '该学号已注册'); checkRegField('regStudentId'); return; }
        if (!name) { setFieldError('regName', '请输入姓名'); return; }
        if (!className) { setFieldError('regClass', '请输入班级'); return; }
        if (!validPhone(phone)) { setFieldError('regPhone', '请输入以 1 开头的 11 位手机号'); checkRegField('regPhone'); return; }
        const pwCheck = passwordStrength(password);
        if (!pwCheck.ok) { setFieldError('regPassword', pwCheck.text); checkRegField('regPassword'); return; }
        if (password !== password2) { setFieldError('regPassword2', '两次密码不一致'); checkRegField('regPassword2'); return; }
        if (flaskMode) {
          try { await request.post('/auth/register', {username:studentId,name,className,dormitory,phone:normalizePhone(phone),password}); state.authMode='login'; render(); toast('注册成功，请登录','success'); }
          catch(err){document.getElementById('register-error').textContent=err.message;} return;
        }
        const user = { id: 'u' + Date.now(), username: studentId, password, name, studentId, className, dormitory, role: 'user', phone: normalizePhone(phone) };
        db.users.push(user);
        if (!await saveDB(db)) return;
        setSession({ userId: user.id, loginAt: new Date().toISOString() });
        state.setSession(getSession());
        state.page = 'checkin';
        state.authMode = 'login';
        toast(`注册成功，欢迎 ${name}`, 'success');
        render();
      });
      ['regStudentId', 'regName', 'regClass', 'regPhone', 'regPassword', 'regPassword2'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('input', () => { clearFieldError(id); checkRegField(id); });
      });
      return;
    }
    if (isStatus && document.getElementById('reset-status-form')) {
      document.getElementById('reset-status-form').addEventListener('submit', async e => {
        e.preventDefault();
        const sno = document.getElementById('statusStudentId').value.trim();
        const phone = document.getElementById('statusPhone').value.trim();
        clearFieldError('statusStudentId');
        const box = document.getElementById('reset-status-result');
        if(flaskMode){try{const result=await request.post('/auth/reset-status',{receipt:phone});box.textContent=({pending:'待处理',approved:'已通过，请联系辅导员获取重置密码',rejected:'未通过',unknown:'查询码无效或暂无记录'})[result.status]||'暂无记录';}catch(err){box.textContent=err.message;}return;}
        if (!validStudentNo(sno)) { setFieldError('statusStudentId', '学号需为 8 位数字，且以 2023 或 2024 开头'); box.innerHTML = ''; return; }
        const user = db.users.find(u => u.studentId === sno || u.username === sno);
        if (!user) { box.innerHTML = '<div class="reset-status-empty">未找到该学号对应的学生</div>'; return; }
        const reqs = (db.resetRequests || []).filter(r => r.studentId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        if (!reqs.length) { box.innerHTML = '<div class="reset-status-empty">暂无密码重置申请记录</div>'; return; }
        box.innerHTML = reqs.map(r => {
          const statusText = { pending: '待处理', approved: '已通过', rejected: '未通过' }[r.status] || r.status;
          const cls = r.status === 'approved' ? 'ok' : r.status === 'rejected' ? 'bad' : 'warn';
          const verified = (!!phone && phone === user.phone) || r.phoneMatched;
          let detail = '';
          if (r.status === 'approved') {
            detail = (verified && r.tempPassword)
              ? `<div class="temp-password">${escapeHtml(r.tempPassword)}</div><div class="field-hint ok">临时密码已验证显示，请使用它登录并及时修改</div>`
              : '<div class="field-hint warn">申请已通过，请填写注册手机号验证后查看临时密码，或联系辅导员获取</div>';
          } else if (r.status === 'rejected') {
            detail = '<div class="field-hint warn">申请未通过，如需帮助请联系辅导员</div>';
          } else {
            detail = '<div class="field-hint info">辅导员正在处理，请稍后再查</div>';
          }
          return `<div class="reset-status-item">
            <div class="reset-status-head"><b>${statusText}</b><span>${fmtDateTime(r.createdAt)}</span><span class="badge ${cls}">${statusText}</span></div>
            ${detail}
          </div>`;
        }).join('');
      });
      return;
    }
    if (document.getElementById('forgot-form')) document.getElementById('forgot-form').addEventListener('submit', async e => {
      e.preventDefault();
      const val = id => document.getElementById(id).value.trim();
      const studentId = val('forgotStudentId');
      const phone = val('forgotPhone');
      const reason = val('forgotReason');
      ['forgotStudentId', 'forgotPhone'].forEach(clearFieldError);
      if(flaskMode){try{const result=await request.post('/auth/reset-request',{username:studentId,phone:normalizePhone(phone),reason});document.getElementById('forgot-error').textContent=result.message+' 查询码：'+result.receipt;}catch(err){document.getElementById('forgot-error').textContent=err.message;}return;}
      if (!validStudentNo(studentId)) { setFieldError('forgotStudentId', '学号需为 8 位数字，且以 2023 或 2024 开头'); checkForgotField('forgotStudentId'); return; }
      const user = db.users.find(u => u.studentId === studentId || u.username === studentId);
      if (!user) {
        document.getElementById('forgot-error').textContent = '未找到该学号对应的学生，请检查学号后重试';
        return;
      }
      const phoneMatched = !!phone && phone === user.phone;
      if ((db.resetRequests || []).some(r => r.studentId === user.id && r.status === 'pending')) {
        document.getElementById('forgot-error').textContent = '已有待处理申请，请等待辅导员处理';
        return;
      }
      db.resetRequests.push({
        id: 'rr' + Date.now(),
        studentId: user.id,
        sno: user.studentId || user.username,
        name: user.name,
        className: user.className || '',
        phone,
        phoneMatched,
        reason,
        status: 'pending',
        createdAt: new Date().toISOString()
      });
      if (!await saveDB(db)) return;
      state.authMode = 'login';
      toast('已提交重置申请，请等待辅导员处理', 'success');
      render();
    });
    ['forgotStudentId', 'forgotPhone'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', () => { clearFieldError(id); checkForgotField(id); });
    });
  });
}

/* ============ 页面骨架：顶部胶囊导航 + 左侧图标栏 ============ */
const NAV = {
  user: [
    { id: 'checkin', pill: '面板', icon: '▦', rail: '面板' },
    { id: 'checkinForm', pill: '打卡', icon: '✚', rail: '打卡' },
    { id: 'pets', pill: '萌宠', icon: '🐾', rail: '萌宠' },
    { id: 'alerts', pill: '预警', icon: '⚠️', rail: '预警' },
    { id: 'knowledge', pill: '知识', icon: '📚', rail: '知识' },
    { id: 'weekly', pill: '周报', icon: '📊', rail: '周报' },
    { id: 'ranking', pill: '榜单', icon: '🏆', rail: '榜单' },
    { id: 'workouts', pill: '运动', icon: '🏃', rail: '运动' }
  ],
  admin: [
    { id: 'summary', pill: '汇总', icon: '▦', rail: '汇总' },
    { id: 'focus', pill: '关注', icon: '🎯', rail: '关注' },
    { id: 'classes', pill: '班级', icon: '🏫', rail: '班级' },
    { id: 'employees', pill: '学生', icon: '👥', rail: '学生' },
    { id: 'notice', pill: '公告', icon: '📢', rail: '公告' },
    { id: 'export', pill: '导出', icon: '⬇', rail: '导出' },
    { id: 'pets', pill: '萌宠', icon: '🐾', rail: '萌宠' }
  ]
};
function logout() { clearSession(); if (flaskMode) { setAccessToken(null); applyCore(emptyCore()); } state.setSession(null); state.page = 'checkin'; state.authMode = 'login'; render(); }

// UI islands inside the original HTML shell. Dispose before replacing its DOM.
const mobileMedia = window.matchMedia('(max-width: 720px)');
let layoutOverride = null;
function isMobileLayout() { return layoutOverride === null ? mobileMedia.matches : layoutOverride === 'mobile'; }
function switchLayout(mode) { layoutOverride = mode; render(); }
function onViewportChange() { if (layoutOverride === null && routingReady) render(); }
let activeIslands = [];
let islandGeneration = 0;
function clearIsland() {
  islandGeneration++;
  for (const island of activeIslands) island.unmount();
  activeIslands = [];
}
function mountIsland(id, component, props) {
  const generation = islandGeneration;
  nextTick(() => {
    if (generation !== islandGeneration) return;
    const host = document.getElementById(id);
    if (!host) return;
    const island = createApp(component, props);
    island.mount(host);
    activeIslands.push(island);
  });
}
async function submitComponentPunch(values) {
  if (saving) return;
  const u = currentUser();
  if (!u || u.role === 'admin' || u.mustChangePassword) return;
  if (todayRecord(u.id)) { toast('当天已打卡，不能重复提交', 'error'); render(); return; }
  punchStore.add({ id: 'p-' + u.id + '-' + today(), userId: u.id, date: today(), ...values, createdAt: new Date().toISOString() });
  if (!await saveDB(db)) return; toast('打卡成功', 'success'); render();
}
function renderShell(body) {
  clearIsland();
  const u = currentUser();
  const nav = NAV[u.role === 'admin' ? 'admin' : 'user'];
  if (isMobileLayout()) {
    pageHtml.value = `<div class="mobile-health-shell"><div id="health-mobile-nav"></div><main class="mobile-health-content">${body}</main></div>`;
    const entries = [...nav, ...(u.role === 'admin' ? [{id:'leaveReview',pill:'请假审批'},{id:'knowledge',pill:'健康知识'}] : [{id:'records',pill:'打卡记录'},{id:'meals',pill:'饮食记录'},{id:'courses',pill:'课程表'},{id:'leaves',pill:'请假申请'}]), {id:'profile',pill:'个人中心'}];
    mountIsland('health-mobile-nav', MobileNav, { name:u.name, admin:u.role==='admin', page:state.page, entries, notice:u.role==='admin'?'':db.notice?.title || '', onNavigate:go, onNotice:showNoticeDetail, onLogout:logout, onDesktop:()=>switchLayout('desktop') });
    return;
  }
  const rec = todayRecord(u.id);
  const d = new Date();
  const monthDates = new Set(db.records.filter(r => r.userId === u.id).map(r => r.date));
  const days = Array.from({ length: d.getDate() }, (_, i) => i + 1);
  pageHtml.value = `
    <header class="topbar">
      <div class="brand-group">
        <button class="round-btn" title="刷新" onclick="render()">↶</button>
        <button class="round-btn" title="菜单" onclick="toggleMenu()">≡</button>
        <div class="brand clickable" onclick="goHome()" title="返回首页"><span class="brand-mark green">✚</span><span>校园健康打卡</span></div>
      </div>
      <nav class="top-nav">
        ${nav.map(n => `<button class="nav-pill ${state.page === n.id ? 'active' : ''}" onclick="go('${n.id}')">${n.pill}</button>`).join('')}
      </nav>
      <div class="top-actions">
        <button class="icon-btn" onclick="switchLayout('mobile')" title="切换移动端预览">▣</button>
        <div class="search-box"><span>⌕</span><input id="global-search" placeholder="搜索记录 / 知识 / 学生" value="${escapeHtml(state.searchKeyword)}" onkeydown="if(event.key==='Enter')doSearch()" /><button class="search-go" onclick="doSearch()" title="搜索">↵</button></div>
        ${u.role !== 'admin' ? `<button class="dark-action" onclick="focusCheckinForm()">今日打卡</button>` : ''}
        <button class="widget-toggle" onclick="toggleWidget()" title="${document.body.classList.contains('widget-hidden') ? '打开数据面板' : '收起数据面板'}">${document.body.classList.contains('widget-hidden') ? '▣ 数据面板' : '▣ 收起面板'}</button>
        <button class="icon-btn" onclick="logout()" title="退出登录">⏻</button>
        <div class="user-chip clickable" onclick="go('profile')" title="个人中心"><span class="avatar">${escapeHtml(u.name.charAt(0))}</span><span class="chip-name">${escapeHtml(u.name)}</span></div>
      </div>
    </header>
    <div class="body-layout">
      <aside class="icon-rail">
        ${nav.map(n => `<button class="rail-btn ${state.page === n.id ? 'active' : ''}" onclick="go('${n.id}')" title="${n.rail}">${n.icon}</button>`).join('')}
        <div class="rail-sep"></div>
        <button class="rail-btn" onclick="logout()" title="退出">↪</button>
        <div class="rail-avatar clickable" onclick="go('profile')" title="个人中心">${escapeHtml(u.name.charAt(0))}</div>
      </aside>
      <main class="content ${u.role === 'admin' ? '' : 'student-content'}">${body}</main>
    </div>
    <aside class="side-widget">
      <button class="widget-close" onclick="toggleWidget()" title="收起">✕</button>
      <div class="widget-head clickable" onclick="go('profile')" title="个人中心">
        <span class="widget-icon">✚</span>
        <div><div class="widget-head-text">今日健康</div><div class="widget-head-sub">${escapeHtml(u.name)} · ${today()}</div></div>
      </div>
      <div class="widget-label">Paid Amount / 今日体温</div>
      <div class="widget-value clickable" onclick="${u.role === 'admin' ? "go('summary')" : (rec ? "showRecordDetail('" + rec.id + "')" : "focusCheckinForm()")}" title="查看详情">${rec ? rec.temperature : '--'}<small> ℃</small></div>
      <div class="widget-bar"><i style="width:${rec ? Math.min(100, Math.max(0, (rec.temperature - 35) / 5 * 100)) : 0}%"></i></div>
      <div class="widget-row"><span>正常 36.0 ~ 37.3</span><span>${rec ? '已记录' : '待打卡'}</span></div>
      <div class="widget-divider"></div>
      <div class="widget-section-title">本月打卡日 · ${d.getMonth() + 1} 月</div>
      <div class="widget-months">
        ${days.map(day => {
          const ds = dateStr(new Date(d.getFullYear(), d.getMonth(), day));
          return `<button class="widget-month ${monthDates.has(ds) ? 'done' : ''} ${day === d.getDate() ? 'today' : ''}" title="查看 ${ds}" onclick="showDateDetail('${ds}')">${day}</button>`;
        }).join('')}
      </div>
      <div class="widget-note">绿色日期代表已完成打卡。连续打卡与体温趋势可在左侧仪表盘查看。</div>
      <button class="widget-btn" onclick="${u.role === 'admin' ? "go('summary')" : "focusCheckinForm()"}">${u.role === 'admin' ? '查看全员汇总' : '立即打卡'}</button>
    </aside>
    ${petFloatHtml()}`;
}

/* ============ 迷你进度条（参考图统计条） ============ */
function miniBars(userId) {
  const week = rangeRate(userId, 7);
  const month = rangeRate(userId, 30);
  const d = new Date();
  const dayOfMonth = d.getDate();
  const monthDates = new Set(db.records.filter(r => r.userId === userId).map(r => r.date));
  let monthDone = 0;
  for (let i = 1; i <= dayOfMonth; i++) {
    if (monthDates.has(dateStr(new Date(d.getFullYear(), d.getMonth(), i)))) monthDone++;
  }
  const items = [
    { label: '近 7 天', done: week.done, total: 7, pct: week.pct, color: 'pink' },
    { label: '近 30 天', done: month.done, total: 30, pct: month.pct, color: 'amber' },
    { label: '本月', done: monthDone, total: dayOfMonth, pct: Math.round(monthDone / dayOfMonth * 100), color: '' }
  ];
  return items.map(it => `
    <div class="mini-bar-card clickable" onclick="switchDashTab('records')" title="查看记录明细">
      <div class="mini-bar-title">${it.label}</div>
      <div class="bar-track">
        <div class="bar-fill ${it.color}" style="width:${it.pct}%"></div>
        <div class="bar-dot" style="left:${it.pct}%"></div>
      </div>
      <div class="mini-bar-foot"><span><b>${it.done}</b> / ${it.total} 天</span><span>${it.pct}%</span></div>
    </div>`).join('');
}

/* ============ 体温趋势图（SVG 折线） ============ */
function chartHtml(userId) {
  const recs = db.records.filter(r => r.userId === userId).sort((a,b) => a.date.localeCompare(b.date)).slice(-7);
  if (recs.length < 2) return '<div class="empty">累计两次打卡后显示体温趋势</div>';
  const W = 520, H = 190, P = 30;
  const temps = recs.map(r => r.temperature);
  const min = Math.min(36, ...temps) - 0.3, max = Math.max(37.5, ...temps) + 0.3;
  const pts = recs.map((r, i) => ({
    x: P + i * (W - 2 * P) / (recs.length - 1),
    y: H - P - (r.temperature - min) / (max - min) * (H - 2 * P),
    r
  }));
  const line = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area = `${P},${H-P} ${line} ${W-P},${H-P}`;
  const grid = [0, 1, 2, 3].map(i => {
    const y = P + i * (H - 2 * P) / 3;
    const val = (max - i * (max - min) / 3).toFixed(1);
    return `<line x1="${P}" y1="${y}" x2="${W-P}" y2="${y}" stroke="#eef0ec" stroke-width="1"/>
            <text x="4" y="${y+4}" font-size="10" fill="#9a9d94">${val}</text>`;
  }).join('');
  const dots = pts.map((p, i) => `
    <circle class="chart-point" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${i === pts.length-1 ? 6 : 4}" fill="#fff" stroke="${i === pts.length-1 ? '#42423A' : '#769365'}" stroke-width="2.5" onclick="showRecordDetail('${p.r.id}')"><title>${p.r.date} · ${p.r.temperature} ℃ · 点击查看</title></circle>
    <text x="${p.x.toFixed(1)}" y="${H-8}" font-size="10" fill="#9a9d94" text-anchor="middle">${p.r.date.slice(5)}</text>`).join('');
  return `
    <div class="chart-wrap">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="体温趋势图">
        <defs><linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#769365" stop-opacity=".22"/>
          <stop offset="100%" stop-color="#769365" stop-opacity="0"/>
        </linearGradient></defs>
        ${grid}
        <polygon points="${area}" fill="url(#areaGrad)"/>
        <polyline points="${line}" fill="none" stroke="#769365" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
        ${dots}
      </svg>
    </div>
    <div class="chart-legend"><span><i class="legend-dot" style="background:#769365"></i>体温记录</span><span>单位：℃</span></div>`;
}

/* ============ 公告（E7） ============ */
function noticeHtml(n) {
  if (!n || !n.title) return '';
  return `
    <div class="notice">
      <div class="notice-icon clickable" onclick="showNoticeDetail()" title="查看公告详情">📢</div>
      <div style="flex:1;">
        <div class="notice-title">${escapeHtml(n.title)}</div>
        <div class="notice-body">${escapeHtml(n.body)}</div>
        ${n.time ? `<div class="notice-time">发布于 ${fmtDateTime(n.time)}</div>` : ''}
      </div>
    </div>`;
}

/* ============ 打卡面板（F2 / 主仪表盘） ============ */
function renderCheckin() {
  const u = currentUser();
  const rec = todayRecord(u.id);
  const records = myRecords();
  const streak = streakDays(u.id);
  const avg = records.length ? (records.reduce((s,r) => s + r.temperature, 0) / records.length).toFixed(1) : '--';
  const abnormal = records.filter(r => r.health !== '健康').length;
  const metricConf = {
    streak: { label: '连续打卡天数', value: streak, unit: '天', delta: '+' + rangeRate(u.id, 7).done + ' pts' },
    total: { label: '累计打卡次数', value: records.length, unit: '次', delta: '全部记录' },
    rate: { label: '近 30 天完成率', value: rangeRate(u.id, 30).pct, unit: '%', delta: '近 30 天' }
  }[state.metric] || { label: '连续打卡天数', value: streak, unit: '天', delta: '连续打卡' };

  const header = pageHeader('▦', `Hey, ${escapeHtml(u.name)}!`, "Let's Analyze your stats! 今天也要保持健康状态", `<span class="date-pill clickable" onclick="showDateDetail('${today()}')" title="查看今日详情">◷ ${today()}</span>`);
  const hero = `
    <div class="dashboard-hero">
      <div class="hero-left">
        <div class="metric-wrap" style="margin-bottom:10px;">
          <button class="metric-select" onclick="toggleMetricMenu()">${metricConf.label} <span>▼</span></button>
          <div class="metric-menu" id="metric-menu">
            <button onclick="switchMetric('streak')">连续打卡天数</button>
            <button onclick="switchMetric('total')">累计打卡次数</button>
            <button onclick="switchMetric('rate')">近 30 天完成率</button>
          </div>
        </div>
        <div class="hero-number-row clickable" onclick="switchDashTab('records')" title="查看记录明细">
          <span class="hero-number">${metricConf.value}</span>
          <span class="hero-unit">${metricConf.unit}</span>
          <span class="hero-delta">${metricConf.delta}</span>
        </div>
        <div class="hero-meta">${rec ? '今日已更新' : '今日待打卡'} · 最近 ${records.length ? records[0].date : '暂无'}</div>
        <div class="hero-cta-row">
          <button class="checkin-cta ${rec ? 'done' : ''}" onclick="${rec ? "showRecordDetail('" + rec.id + "')" : "focusCheckinForm()"}">
            <span class="cta-mark">${rec ? '✓' : '✚'}</span>
            <span>${rec ? '今日已打卡 · 查看记录' : '开始今日打卡'}</span>
            <span class="cta-arrow">→</span>
          </button>
        </div>
        <div class="mini-bars">${miniBars(u.id)}</div>
      </div>
      <div class="hero-right">
        <div class="float-card clickable" onclick="focusCheckinForm()" title="前往每日打卡">
          <div class="float-top"><span class="float-icon">🌡</span><span class="float-arrow">↗</span></div>
          <div><div class="float-label">今日体温</div><div class="float-value">${rec ? rec.temperature : '--'}<small> ℃</small></div></div>
          <div class="pager-dots"><i class="pager-dot active"></i><i class="pager-dot"></i><i class="pager-dot"></i></div>
        </div>
        <div class="float-card clickable" onclick="switchDashTab('records')" title="查看打卡记录">
          <div class="float-top"><span class="float-icon">✚</span><span class="float-arrow">↗</span></div>
          <div><div class="float-label">健康状态</div><div class="float-value" style="font-size:22px;">${rec ? escapeHtml(rec.health) : '待打卡'}</div></div>
          <div class="pager-dots"><i class="pager-dot"></i><i class="pager-dot active"></i><i class="pager-dot"></i></div>
        </div>
      </div>
    </div>`;

  const formCard = rec ? `
    <div class="panel">
      <h2 class="panel-title">今日打卡详情</h2>
      <p class="panel-sub">当天已打卡，表单已自动禁用</p>
      <div class="status-done"><span class="tick">✓</span>今日已完成健康打卡，无需重复提交</div>
      <div class="info-grid">
        <div class="info-item"><div class="info-label">体温</div><div class="info-value">${rec.temperature} ℃</div></div>
        <div class="info-item"><div class="info-label">健康状况</div><div class="info-value">${escapeHtml(rec.health)}</div></div>
        <div class="info-item"><div class="info-label">备注</div><div class="info-value">${escapeHtml(rec.remark || '无')}</div></div>
        <div class="info-item"><div class="info-label">提交时间</div><div class="info-value">${fmtDateTime(rec.createdAt)}</div></div>
      </div>
    </div>` : `
    <div class="panel">
      <h2 class="panel-title">提交今日健康打卡</h2>
      <p class="panel-sub">请如实填写体温与健康状况（POST 提交）</p>
      <form id="checkin-form" novalidate>
        <div class="form-grid">
          <div class="form-group">
            <label class="form-label" for="temperature">体温（℃）<span class="req">*</span></label>
            <input class="input" id="temperature" type="number" step="0.1" min="34" max="45" placeholder="例如 36.5" />
            <div class="field-error" id="err-temperature"></div>
          </div>
          <div class="form-group">
            <label class="form-label" for="health">健康状况<span class="req">*</span></label>
            <select class="select" id="health">
              <option value="">请选择</option>
              <option value="健康">健康</option>
              <option value="轻微不适">轻微不适</option>
              <option value="发烧/咳嗽">发烧/咳嗽</option>
              <option value="其他异常">其他异常</option>
            </select>
            <div class="field-error" id="err-health"></div>
          </div>
          <div class="form-group full">
            <label class="form-label" for="remark">备注</label>
            <textarea class="textarea" id="remark" placeholder="如有不适，请详细描述（选填）"></textarea>
          </div>
        </div>
        <div class="form-actions"><button type="submit" class="btn btn-green">提交打卡</button></div>
      </form>
    </div>`;

  const dots = '<div class="gcard-dots">' + '<i></i>'.repeat(22) + '</div>';
  const g1 = `
      <div class="gcard green clickable" onclick="switchDashTab('records')" title="查看记录明细">
        <div class="gcard-top"><span class="gcard-icon">✚</span><span class="gcard-arrow">↗</span></div>
        <div><div class="gcard-title">健康打卡 · 累计次数</div><div class="gcard-value">${records.length} <small>次</small></div></div>
        ${dots}
        <div class="gcard-foot"><span>正常 ${records.length - abnormal} 次</span><span>${records.length ? records[records.length-1].date : '--'}</span></div>
      </div>`;
  const g2 = `
      <div class="gcard amber clickable" onclick="focusCheckinForm()" title="前往每日打卡">
        <div class="gcard-top"><span class="gcard-icon">🔥</span><span class="gcard-arrow">↗</span></div>
        <div><div class="gcard-title">连续打卡 · 完成率</div><div class="gcard-value">${streak} <small>天 / ${rangeRate(u.id, 30).pct}%</small></div></div>
        ${dots}
        <div class="gcard-foot"><span>近 30 天 ${rangeRate(u.id, 30).done}/30</span><span>平均 ${avg} ℃</span></div>
      </div>`;

  const chartPanel = `
    <div class="panel" style="margin-bottom:0;">
      <h2 class="panel-title">体温趋势 · Health History</h2>
      <p class="panel-sub">最近 ${Math.min(records.length, 7)} 次打卡记录</p>
      ${chartHtml(u.id)}
    </div>`;

  const bottom = `
    <div class="panel" style="margin-top:18px;">
      <h2 class="panel-title">最近打卡 <span style="font-weight:400;color:var(--muted);font-size:12px;">Recent Changes</span></h2>
      <p class="panel-sub">个人记录速览</p>
      <div class="table-wrap"><table>
        <thead><tr><th>日期</th><th>体温</th><th>健康状况</th><th>状态</th></tr></thead>
        <tbody>${records.slice(0,5).map(r => `<tr class="clickable-row" onclick="showRecordDetail('${r.id}')"><td>${r.date}</td><td>${r.temperature} ℃</td><td>${escapeHtml(r.health)}</td><td><span class="badge ${r.health === '健康' ? 'ok' : 'bad'}">${r.health === '健康' ? '正常' : '异常'}</span></td></tr>`).join('') || '<tr><td colspan="4" class="empty">暂无记录</td></tr>'}</tbody>
      </table></div>
      <div style="margin-top:14px;"><button class="btn btn-link" onclick="go('records')">查看全部记录 →</button></div>
    </div>`;

  const tabs = `
    <div class="section-tabs">
      <button class="section-tab ${state.dashTab === 'overview' ? 'active' : ''}" onclick="switchDashTab('overview')">今日概览</button>
      <button class="section-tab" onclick="focusCheckinForm()">每日打卡 ↗</button>
      <button class="section-tab ${state.dashTab === 'records' ? 'active' : ''}" onclick="switchDashTab('records')">记录明细</button>
    </div>`;
  const recordsView = `
    <div class="panel">
      <h2 class="panel-title">打卡记录明细</h2><p class="panel-sub">共 ${records.length} 条 · 按日期倒序</p>
      <div class="table-wrap"><table>
        <thead><tr><th>日期</th><th>体温</th><th>健康状况</th><th>备注</th><th>提交时间</th></tr></thead>
        <tbody>${records.map(r => `<tr class="clickable-row" onclick="showRecordDetail('${r.id}')"><td>${r.date}</td><td>${r.temperature} ℃</td><td><span class="badge ${r.health === '健康' ? 'ok' : 'bad'}">${escapeHtml(r.health)}</span></td><td>${escapeHtml(r.remark || '-')}</td><td>${fmtDateTime(r.createdAt)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">暂无记录，先去每日打卡吧</td></tr>'}</tbody>
      </table></div>
    </div>`;
  const overview = `<div class="overview-grid">${g1}${g2}${chartPanel}</div>${bottom}`;
  const mainView = state.dashTab === 'form' ? formCard : state.dashTab === 'records' ? recordsView : overview;
  renderShell(header + hero + noticeHtml(db.notice) + tabs + mainView);

  bindCheckinForm();
}

/* ============ 打卡表单校验与提交（通用） ============ */
function bindCheckinForm() {
  nextTick(() => {
    const u = currentUser();
    const form = document.getElementById('checkin-form');
    if (!form) return;
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (todayRecord(u.id)) { toast('当天已打卡，不能重复提交', 'error'); render(); return; }
      clearFieldError('temperature');
      clearFieldError('health');
      const tempValue = document.getElementById('temperature').value.trim();
      const temperature = parseFloat(tempValue);
      const health = document.getElementById('health').value;
      const remark = document.getElementById('remark').value.trim();
      const fieldVal = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
      const sleep = fieldVal('sleep');
      const exercise = parseFloat(fieldVal('exercise')) || 0;
      const water = parseFloat(fieldVal('water')) || 0;
      const mood = fieldVal('mood') || '一般';
      const symptoms = [...document.querySelectorAll('input[name="symptom"]:checked')].map(x => x.value).filter(v => v !== '无症状');
      let firstError = null;
      if (!tempValue || isNaN(temperature)) {
        setFieldError('temperature', '请填写体温'); firstError = firstError || 'temperature';
      } else if (temperature < 35 || temperature > 42) {
        setFieldError('temperature', '体温应在 35℃ ~ 42℃ 之间'); firstError = firstError || 'temperature';
      }
      if (!health) {
        setFieldError('health', '请选择健康状况'); firstError = firstError || 'health';
      }
      if (firstError) {
        toast('请完善必填信息', 'error');
        const el = document.getElementById(firstError);
        if (el) el.focus();
        return;
      }
      punchStore.add({ id: 'p-' + u.id + '-' + today(), userId: u.id, date: today(), temperature, health, sleep, exercise, water, mood, symptoms, remark, createdAt: new Date().toISOString() });
      if (!await saveDB(db)) return; toast('打卡成功', 'success'); render();
    });
    ['temperature', 'health'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener(id === 'health' ? 'change' : 'input', () => clearFieldError(id));
    });
  });
}

/* ============ F3 打卡记录（含筛选） ============ */
function setRecordFilter(key, value) { state.recordFilter[key] = value; render(); }
function resetRecordFilter() { state.recordFilter = { health: 'all', month: 'all' }; render(); }
function renderRecords() {
  const f = state.recordFilter;
  const all = myRecords();
  const records = all.filter(r => {
    if (f.health !== 'all' && r.health !== f.health) return false;
    if (f.month !== 'all' && !r.date.startsWith(f.month)) return false;
    return true;
  });
  const good = all.filter(r => r.health === '健康').length;
  const months = [...new Set(all.map(r => r.date.slice(0, 7)))].sort().reverse();
  const header = pageHeader('☰', '打卡记录', '按日期倒序展示，支持按健康状况与月份筛选');
  const tiles = `
    <div class="card-row">
      <div class="tile"><div class="tile-head"><span class="tile-label">累计记录</span><span class="tile-icon olive">☰</span></div><div class="tile-value">${all.length} <small>条</small></div></div>
      <div class="tile"><div class="tile-head"><span class="tile-label">健康次数</span><span class="tile-icon green">✚</span></div><div class="tile-value">${good} <small>次</small></div></div>
      <div class="tile"><div class="tile-head"><span class="tile-label">连续天数</span><span class="tile-icon blue">🔥</span></div><div class="tile-value">${currentStreak.value} <small>天</small></div></div>
    </div>`;
  const filterBar = `
    <div class="filter-bar">
      <span class="filter-label">筛选</span>
      <select class="select" style="width:auto;min-width:130px;" onchange="setRecordFilter('health', this.value)">
        <option value="all" ${f.health === 'all' ? 'selected' : ''}>全部状态</option>
        ${['健康','轻微不适','发烧/咳嗽','其他异常'].map(h => `<option value="${h}" ${f.health === h ? 'selected' : ''}>${h}</option>`).join('')}
      </select>
      <select class="select" style="width:auto;min-width:130px;" onchange="setRecordFilter('month', this.value)">
        <option value="all" ${f.month === 'all' ? 'selected' : ''}>全部月份</option>
        ${months.map(m => `<option value="${m}" ${f.month === m ? 'selected' : ''}>${m}</option>`).join('')}
      </select>
      <button class="btn btn-outline" onclick="resetRecordFilter()">重置</button>
      <span class="filter-count">筛选出 ${records.length} / ${all.length} 条</span>
    </div>`;
  const rows = records.map(r => `
    <tr class="clickable-row" onclick="showRecordDetail('${r.id}')"><td>${r.date}</td><td>${r.temperature} ℃</td>
    <td><span class="badge ${r.health === '健康' ? 'ok' : 'bad'}">${escapeHtml(r.health)}</span></td>
    <td>${escapeHtml(r.remark || '-')}</td><td>${fmtDateTime(r.createdAt)}</td></tr>`).join('');
  if (isMobileLayout()) {
    renderShell(header + tiles + filterBar + '<div id="health-mobile-records"></div>');
    mountIsland('health-mobile-records', MobileRecords, { records, onSelect:showRecordDetail });
    return;
  }
  renderShell(header + tiles + filterBar + `
    <div class="panel">
      <h2 class="panel-title">我的打卡记录</h2><p class="panel-sub">点击任意一行查看详情</p>
      <div class="table-wrap"><table>
        <thead><tr><th>日期</th><th>体温</th><th>健康状况</th><th>备注</th><th>提交时间</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5" class="empty">当前筛选条件下暂无记录</td></tr>'}</tbody>
      </table></div>
    </div>`);
}

/* ============ F4 管理端汇总 ============ */
function setDeptFilter(v) { state.deptFilter = v; render(); }
function renderSummary() {
  const allRows = summaryRows();
  const depts = [...new Set(allRows.map(r => r.user.className))].sort();
  const rows = state.deptFilter === 'all' ? allRows : allRows.filter(r => r.user.className === state.deptFilter);
  const checked = rows.filter(r => r.doneToday).length;
  const abnormal = rows.filter(r => r.latest && r.latest.health !== '健康').length;
  const visibleIds = new Set(rows.map(r => r.user.id));
  const alerts = db.records.filter(r => visibleIds.has(r.userId) && (r.health !== '健康' || r.temperature > 37.3))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  const header = pageHeader('▦', '管理汇总', state.deptFilter === 'all' ? '全员打卡状态总览，未打卡自动标红' : `${escapeHtml(state.deptFilter)} · 按班级查看打卡状态`, `<span class="date-pill">◷ ${today()}</span>`);
  const hero = `
    <div class="hero">
      <div><div style="display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;">
        <span class="hero-number">${checked}<span style="font-size:30px;color:var(--muted)">/${rows.length}</span></span>
        <span class="hero-delta">今日已打卡</span></div>
        <div class="hero-meta">未打卡 ${rows.length - checked} 人 · 异常 ${abnormal} 人</div>
      </div>
      <div class="mini-bars">
        <div class="mini-bar-card clickable" onclick="go('export')" title="查看导出数据"><div class="mini-bar-title">今日完成率</div><div class="bar-track"><div class="bar-fill" style="width:${rows.length ? Math.round(checked/rows.length*100) : 0}%"></div><div class="bar-dot" style="left:${rows.length ? Math.round(checked/rows.length*100) : 0}%"></div></div><div class="mini-bar-foot"><span><b>${checked}</b> / ${rows.length} 人</span><span>${rows.length ? Math.round(checked/rows.length*100) : 0}%</span></div></div>
        <div class="mini-bar-card clickable" onclick="go('notice')" title="发布打卡提醒"><div class="mini-bar-title">健康人数</div><div class="bar-track"><div class="bar-fill columbia" style="width:${rows.length ? Math.round((rows.length-abnormal)/rows.length*100) : 0}%"></div><div class="bar-dot" style="left:${rows.length ? Math.round((rows.length-abnormal)/rows.length*100) : 0}%"></div></div><div class="mini-bar-foot"><span><b>${rows.length-abnormal}</b> / ${rows.length} 人</span><span>健康</span></div></div>
      </div>
    </div>`;
  const tiles = `
    <div class="card-row">
      <div class="tile"><div class="tile-head"><span class="tile-label">学生总数</span><span class="tile-icon olive">▦</span></div><div class="tile-value">${rows.length} <small>人</small></div></div>
      <div class="tile"><div class="tile-head"><span class="tile-label">今日已打卡</span><span class="tile-icon green">✓</span></div><div class="tile-value">${checked} <small>人</small></div></div>
      <div class="tile"><div class="tile-head"><span class="tile-label">今日未打卡</span><span class="tile-icon blue">!</span></div><div class="tile-value" style="color:var(--danger)">${rows.length - checked} <small>人</small></div></div>
    </div>`;
  const filterBar = `
    <div class="filter-bar">
      <span class="filter-label">班级</span>
      <select class="select" style="width:auto;min-width:140px;" onchange="setDeptFilter(this.value)">
        <option value="all" ${state.deptFilter === 'all' ? 'selected' : ''}>全部班级</option>
        ${depts.map(d => `<option value="${escapeHtml(d)}" ${state.deptFilter === d ? 'selected' : ''}>${escapeHtml(d)}</option>`).join('')}
      </select>
      <span class="filter-count">当前 ${rows.length} 人 · 点击行查看档案</span>
    </div>`;
  const alertRows = alerts.map(r => {
    const u = db.users.find(x => x.id === r.userId);
    const ct = latestContact(r.userId);
    return `<tr class="clickable-row" onclick="showRecordDetail('${r.id}')">
      <td>${r.date}</td><td>${escapeHtml(u ? u.name : '-')}</td><td>${r.temperature} ℃</td>
      <td><span class="badge bad">${escapeHtml(r.health)}</span></td>
      <td>${ct ? `<span class="badge ok">已联系</span>` : '<span class="badge warn">待处置</span>'}</td>
      <td><button class="btn btn-danger" style="padding:6px 12px;font-size:12px;" onclick="event.stopPropagation();showContactStudent('${r.userId}')">联系学生</button></td>
    </tr>`;
  }).join('');
  const alertPanel = `
    <div class="panel">
      <h2 class="panel-title">异常预警 <span class="badge bad">${alerts.length}</span></h2>
      <p class="panel-sub">最近体温偏高或健康状态异常的记录，请立即联系学生并记录处置结果</p>
      <div class="table-wrap"><table>
        <thead><tr><th>日期</th><th>姓名</th><th>体温</th><th>健康状况</th><th>处置状态</th><th>操作</th></tr></thead>
        <tbody>${alertRows || '<tr><td colspan="6" class="empty">暂无异常记录，全员健康</td></tr>'}</tbody>
      </table></div>
    </div>`;
  renderShell(header + hero + tiles + filterBar + `
    <div class="panel">
      <h2 class="panel-title">全员最新打卡状态 <span style="font-weight:400;color:var(--muted);font-size:12px;">（未打卡标红）</span></h2>
      <p class="panel-sub">按学生展示最近一次打卡数据</p>
      <div id="health-summary-host" class="table-wrap"></div>
    </div>` + alertPanel);
  mountIsland('health-summary-host', AdminSummaryTable, { rows, onSelect: showUserDetail });
}

/* ============ E7 打卡提醒 ============ */
function renderNotice() {
  const n = db.notice;
  state.noticeDraft = state.noticeDraft || { title: n.title, body: n.body };
  renderShell(`
    ${pageHeader('📢', '打卡提醒', '发布后置顶展示在学生打卡页，学生打卡时可见')}
    ${noticeHtml(state.noticeDraft)}
    <div class="panel">
      <h2 class="panel-title">置顶公告设置</h2><p class="panel-sub">编辑后点击发布，学生端即时可见</p>
      <div class="form-group" style="margin-bottom:16px;">
        <label class="form-label" for="notice-title">公告标题</label>
        <input class="input" id="notice-title" value="${escapeHtml(state.noticeDraft.title)}" placeholder="例如：打卡提醒" />
      </div>
      <div class="form-group">
        <label class="form-label" for="notice-body">公告内容</label>
        <textarea class="textarea" id="notice-body" placeholder="输入提醒内容">${escapeHtml(state.noticeDraft.body)}</textarea>
      </div>
      <div class="form-actions"><button class="btn btn-green" onclick="saveNotice()">发布并置顶</button>${n.id ? '<button class="btn btn-outline" onclick="removePinnedNotice()">删除置顶公告</button>' : ''}</div>
    </div>`);
}
async function saveNotice() {
  if (saving || currentUser()?.role !== 'admin') return;
  db.notice = {
    ...(db.notice.id ? {id:db.notice.id} : {}), pinned:true,
    title: document.getElementById('notice-title').value.trim(),
    body: document.getElementById('notice-body').value.trim(),
    time: new Date().toISOString()
  };
  if (!db.notice.title || !db.notice.body) { db.notice=clone(coreBaseline.notice); toast('请填写公告标题和内容','error'); return; }
  state.noticeDraft = null; if (!await saveDB(db)) return; toast('公告已发布并置顶', 'success'); render();
}

async function removePinnedNotice() {
  if (saving || currentUser()?.role !== 'admin' || !db.notice.id || !window.confirm('确定删除当前置顶公告？')) return;
  db.notice={...db.notice,pinned:false}; state.noticeDraft=null;
  if (!await saveDB(db)) return;
  toast('公告已删除','success'); render();
}
/* ============ O8 数据导出 ============ */
function renderExport() {
  const all = [...db.records].sort((a,b) => b.date.localeCompare(a.date));
  const rows = all.map(r => {
    const u = db.users.find(x => x.id === r.userId);
    return `<tr class="clickable-row" onclick="showRecordDetail('${r.id}')"><td>${r.date}</td><td>${escapeHtml(u ? u.name : '-')}</td><td>${escapeHtml(u ? u.className : '-')}</td><td>${r.temperature} ℃</td><td>${escapeHtml(r.health)}</td><td>${escapeHtml(r.remark || '-')}</td></tr>`;
  }).join('');
  renderShell(`
    ${pageHeader('⬇', '数据导出', '前端直接生成 CSV / HTML 表格，支持打印为 PDF')}
    <div class="gradient-row">
      <div class="gcard green clickable" onclick="go('summary')" title="查看管理汇总"><div class="gcard-top"><span class="gcard-icon">☰</span><span class="gcard-arrow">↗</span></div><div><div class="gcard-title">数据总条数</div><div class="gcard-value">${all.length} <small>条</small></div></div><div class="gcard-foot">全员打卡记录</div></div>
      <div class="gcard air clickable" onclick="go('summary')" title="查看学生汇总"><div class="gcard-top"><span class="gcard-icon">▦</span><span class="gcard-arrow">↗</span></div><div><div class="gcard-title">学生数量</div><div class="gcard-value">${db.users.filter(u=>u.role!=='admin').length} <small>人</small></div></div><div class="gcard-foot">不含辅导员</div></div>
      <div class="gcard violet clickable" onclick="exportCSV()" title="点击导出 CSV"><div class="gcard-top"><span class="gcard-icon">⬇</span><span class="gcard-arrow">↗</span></div><div><div class="gcard-title">支持格式</div><div class="gcard-value" style="font-size:22px;">CSV / HTML</div></div><div class="gcard-foot">浏览器本地生成</div></div>
    </div>
    <div class="panel">
      <h2 class="panel-title">数据预览</h2><p class="panel-sub">共 ${all.length} 条记录</p>
      <div class="table-wrap"><table>
        <thead><tr><th>日期</th><th>姓名</th><th>班级</th><th>体温</th><th>健康状况</th><th>备注</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="6" class="empty">暂无数据可导出</td></tr>'}</tbody>
      </table></div>
      <div class="form-actions">
        <button class="btn btn-green" onclick="exportCSV()">导出 CSV 表格</button>
        <button class="btn btn-outline" onclick="exportHTML()">导出 HTML 表格</button>
        <button class="btn btn-outline" onclick="printTable()">打印 / 另存为 PDF</button>
      </div>
    </div>`);
}
function downloadFile(filename, content, type) {
  const blob = new Blob(['\ufeff' + content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click();
  a.remove(); URL.revokeObjectURL(url);
}
function exportCSV() {
  if (!requireAdmin('导出全员数据')) return;
  const lines = [['日期','学号','姓名','班级','宿舍','体温','健康状况','睡眠','运动(分钟)','饮水(杯)','心情','症状','备注','提交时间'].join(',')];
  [...db.records].sort((a,b) => b.date.localeCompare(a.date)).forEach(r => {
    const u = db.users.find(x => x.id === r.userId);
    lines.push([
      r.date, u ? u.studentId : '', u ? u.name : '', u ? u.className : '', u ? u.dormitory : '',
      r.temperature, r.health, r.sleep || '', r.exercise || 0, r.water || 0, r.mood || '',
      `"${String(r.symptoms && r.symptoms.length ? r.symptoms.join('、') : '无症状').replace(/"/g,'""')}"`,
      `"${String(r.remark||'').replace(/"/g,'""')}"`, fmtDateTime(r.createdAt)
    ].join(','));
  });
  downloadFile(`校园健康打卡数据_${today()}.csv`, lines.join('\n'), 'text/csv;charset=utf-8');
  toast('CSV 已导出', 'success');
}
function exportHTML() {
  if (!requireAdmin('导出全员数据')) return;
  const rows = [...db.records].sort((a,b) => b.date.localeCompare(a.date)).map(r => {
    const u = db.users.find(x => x.id === r.userId);
    return `<tr><td>${r.date}</td><td>${escapeHtml(u ? u.name : '')}</td><td>${escapeHtml(u ? u.className : '')}</td><td>${r.temperature}</td><td>${escapeHtml(r.health)}</td><td>${escapeHtml(r.sleep||'')}</td><td>${r.exercise||0}</td><td>${r.water||0}</td><td>${escapeHtml(r.mood||'')}</td><td>${escapeHtml(r.remark||'')}</td></tr>`;
  }).join('');
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>校园健康打卡数据</title><style>body{font-family:sans-serif;padding:24px}table{border-collapse:collapse;width:100%;font-size:13px}th,td{border:1px solid #ccc;padding:8px;text-align:left}th{background:#eef1ed}</style></head><body><h2>校园健康打卡数据 ${today()}</h2><table><thead><tr><th>日期</th><th>姓名</th><th>班级</th><th>体温</th><th>健康状况</th><th>睡眠</th><th>运动</th><th>饮水</th><th>心情</th><th>备注</th></tr></thead><tbody>${rows}</tbody></table></body></html>`;
  downloadFile(`校园健康打卡数据_${today()}.html`, html, 'text/html;charset=utf-8');
  toast('HTML 表格已导出', 'success');
}
function printTable() { if (!requireAdmin('打印全员数据')) return; window.print(); }

/* ============ F5 个人中心（嵌套标签） ============ */
function editOwnProfile() {
  const u=currentUser(); if(!u || saving) return;
  showModal('编辑个人资料', `<div class="form-grid"><div class="form-group"><label class="form-label">姓名</label><input id="own-name" class="input" value="${escapeHtml(u.name)}"></div><div class="form-group"><label class="form-label">手机号</label><input id="own-phone" class="input" value="${escapeHtml(u.phone)}"></div><div class="form-group full"><label class="form-label">宿舍</label><input id="own-dorm" class="input" value="${escapeHtml(u.dormitory)}"></div></div><div class="form-actions"><button class="btn btn-green" onclick="saveOwnProfile()">保存</button><button class="btn btn-outline" onclick="closeModal()">取消</button></div>`);
}
async function saveOwnProfile() {
  const u=currentUser(); if(!u || saving) return;
  const name=document.getElementById('own-name').value.trim(), phone=document.getElementById('own-phone').value.trim(), dormitory=document.getElementById('own-dorm').value.trim();
  if(!name || !validPhone(phone)) { toast('请填写姓名及有效手机号','error'); return; }
  Object.assign(u,{name,phone:normalizePhone(phone),dormitory});
  if(!await saveDB(db)) return;
  closeModal(); toast('个人资料已更新','success'); render();
}
function switchProfileTab(tab) { navigate(pathFor('profile', tab)); }
function openOwnPassword(){
  showModal('修改密码', `<form id="own-password-form"><label>原密码</label><input class="input" id="own-old-pw" type="password" autocomplete="current-password" required><label>新密码（8–128位，含字母和数字）</label><input class="input" id="own-new-pw" type="password" autocomplete="new-password" required><label>确认密码</label><input class="input" id="own-confirm-pw" type="password" autocomplete="new-password" required><button type="button" class="btn btn-green" onclick="submitOwnPassword()">保存</button></form>`);
}
async function submitOwnPassword(){
  const oldPassword=document.getElementById('own-old-pw').value,newPassword=document.getElementById('own-new-pw').value;
  if(newPassword!==document.getElementById('own-confirm-pw').value){toast('两次密码不一致','error');return;}
  try{await request.post('/auth/change-password',{oldPassword,newPassword});closeModal();logout();toast('密码已修改，请重新登录','success');}catch(err){toast(err.message,'error');}
}
function renderProfile() {
  const u = currentUser();
  const tabs = `
    <div class="section-tabs">
      <button class="section-tab ${state.profileTab === 'records' ? 'active' : ''}" onclick="switchProfileTab('records')">我的记录</button>
      <button class="section-tab ${state.profileTab === 'profile' ? 'active' : ''}" onclick="switchProfileTab('profile')">个人资料</button>
    </div>`;
  let inner;
  if (state.profileTab === 'records') {
    const records = myRecords();
    const rows = records.map(r => `<tr class="clickable-row" onclick="showRecordDetail('${r.id}')"><td>${r.date}</td><td>${r.temperature} ℃</td><td><span class="badge ${r.health === '健康' ? 'ok' : 'bad'}">${escapeHtml(r.health)}</span></td><td>${escapeHtml(r.remark || '-')}</td></tr>`).join('');
    inner = `<div class="panel"><h2 class="panel-title">我的记录</h2><p class="panel-sub">共 ${records.length} 条</p>
      <div class="table-wrap"><table><thead><tr><th>日期</th><th>体温</th><th>健康状况</th><th>备注</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="4" class="empty">暂无记录</td></tr>'}</tbody></table></div></div>`;
  } else {
    inner = `<div class="panel"><h2 class="panel-title">个人资料</h2><p class="panel-sub">账号基本信息</p>
      <div class="info-grid" style="margin-top:0;">
        <div class="info-item"><div class="info-label">姓名</div><div class="info-value">${escapeHtml(u.name)}</div></div>
        <div class="info-item"><div class="info-label">账号</div><div class="info-value">${escapeHtml(u.username)}</div></div>
        <div class="info-item"><div class="info-label">班级</div><div class="info-value">${escapeHtml(u.className)}</div></div>
        <div class="info-item"><div class="info-label">手机号</div><div class="info-value">${escapeHtml(u.phone)}</div></div>
        <div class="info-item"><div class="info-label">角色</div><div class="info-value">${u.role === 'admin' ? '辅导员' : '学生'}</div></div>
        <div class="info-item"><div class="info-label">连续打卡</div><div class="info-value" style="color:var(--asparagus-dark)">${streakDays(u.id)} 天</div></div>
      </div><div class="form-actions"><button class="btn btn-outline" onclick="editOwnProfile()">编辑个人资料</button>${flaskMode ? '<button class="btn btn-outline" onclick="openOwnPassword()">修改密码</button>' : ''}</div></div>`;
  }
  renderShell(`
    ${pageHeader('👤', '个人中心', '查看我的打卡记录与个人资料', `<button class="btn btn-outline" onclick="go('checkinForm')">去打卡</button>`)}
    <div class="card-row">
      <div class="tile"><div class="tile-head"><span class="tile-label">累计打卡</span><span class="tile-icon olive">☰</span></div><div class="tile-value">${myRecords().length} <small>次</small></div></div>
      <div class="tile"><div class="tile-head"><span class="tile-label">连续打卡</span><span class="tile-icon green">🔥</span></div><div class="tile-value">${streakDays(u.id)} <small>天</small></div></div>
      <div class="tile"><div class="tile-head"><span class="tile-label">所属班级</span><span class="tile-icon blue">▦</span></div><div class="tile-value" style="font-size:24px;">${escapeHtml(u.className)}</div></div>
    </div>
    ${tabs}${inner}
    <div class="panel"><h2 class="panel-title">本月打卡日历</h2><p class="panel-sub">绿色为已打卡，红色为异常，点击日期查看详情</p>${renderCalendarHtml(u.id)}</div>`);
}

/* ============ 智能搜索 ============ */
function searchTokens(q) {
  const raw = String(q || '').toLowerCase().trim();
  if (!raw) return [];
  const tokens = raw.split(/[\s,，、]+/).filter(Boolean);
  const out = [];
  tokens.forEach(t => {
    out.push(t);
    if (/[\u4e00-\u9fa5]/.test(t) && t.length > 2) {
      for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2));
    }
    Object.keys(SEARCH_SYNONYMS).forEach(key => {
      if (t.includes(key) || key.includes(t)) SEARCH_SYNONYMS[key].forEach(s => out.push(s.toLowerCase()));
    });
  });
  return [...new Set(out)].filter(Boolean);
}
function smartMatch(query, fields) {
  const tokens = searchTokens(query);
  if (!tokens.length) return 1;
  let score = 0;
  fields.forEach(f => {
    const hay = String(f.text == null ? '' : f.text).toLowerCase();
    if (!hay) return;
    tokens.forEach(t => {
      if (hay.includes(t)) score += (t.length >= 2 ? 2 : 1) * (f.weight || 1);
    });
  });
  return score;
}
function hl(text, query) {
  const s = escapeHtml(String(text == null ? '' : text));
  const tokens = searchTokens(query).filter(t => t.length >= 2).sort((a, b) => b.length - a.length);
  let out = s;
  tokens.forEach(t => {
    if (out.includes('<mark>')) return;
    const re = new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'i');
    out = out.replace(re, '<mark>$1</mark>');
  });
  return out;
}
function pushSearchHistory(kw) {
  if (!kw) return;
  const list = [kw, ...state.searchHistory.filter(x => x !== kw)].slice(0, 8);
  state.searchHistory = list;
  saveSearchHistory(list);
}
function setSearchTab(tab) { state.searchTab = tab; render(); }
function useSearchSuggest(kw) {
  const input = document.getElementById('search-page-input');
  if (input) input.value = kw;
  state.searchKeyword = kw;
  pushSearchHistory(kw);
  render();
}
function toggleSearchSuggest(show) {
  const box = document.getElementById('search-suggest');
  if (box) box.style.display = show ? 'block' : 'none';
}
function renderSearchSuggest() {
  const input = document.getElementById('search-page-input');
  const box = document.getElementById('search-suggest');
  if (!input || !box) return;
  const v = input.value.trim();
  const pool = v
    ? [...new Set([...HOT_SEARCHES, ...state.searchHistory].filter(x => x.includes(v) || v.includes(x)))]
    : [...new Set([...state.searchHistory, ...HOT_SEARCHES])];
  const list = pool.slice(0, 7);
  box.innerHTML = list.length
    ? `<div class="suggest-head">${v ? '相关搜索' : '热门 / 历史搜索'}</div>${list.map(x => `<button type="button" onclick="useSearchSuggest('${escapeHtml(x).replace(/'/g, "\\'")}')">⌕ ${escapeHtml(x)}</button>`).join('')}${state.searchHistory.length ? `<button type="button" class="suggest-clear" onclick="clearSearchHistory()">清空历史</button>` : ''}`
    : '<div class="suggest-empty">没有建议，按回车直接搜索</div>';
  box.style.display = 'block';
}
function clearSearchHistory() { state.searchHistory = []; saveSearchHistory([]); renderSearchSuggest(); }

function renderSearch() {
  const kw = state.searchKeyword;
  const me = currentUser();
  const isAdmin = me.role === 'admin';
  const tokens = searchTokens(kw);

  const recordHits = db.records.filter(r => {
    if (!isAdmin && r.userId !== me.id) return false;
    if (!kw) return true;
    const u = db.users.find(x => x.id === r.userId);
    return smartMatch(kw, [
      { text: u && u.name, weight: 3 }, { text: u && u.className, weight: 2 },
      { text: r.date, weight: 2 }, { text: r.temperature, weight: 2 },
      { text: r.health, weight: 3 }, { text: r.remark, weight: 2 },
      { text: r.sleep, weight: 1 }, { text: r.mood, weight: 1 },
      { text: (r.symptoms || []).join(' '), weight: 2 }
    ]) > 0;
  }).map(r => ({ r, u: db.users.find(x => x.id === r.userId) }))
    .sort((a, b) => b.r.date.localeCompare(a.r.date));

  const articleHits = !kw ? [] : HEALTH_ARTICLES.map(a => ({
    a, score: smartMatch(kw, [
      { text: a.title, weight: 4 }, { text: a.cat, weight: 2 },
      { text: a.summary, weight: 2 }, { text: a.content, weight: 1 }
    ])
  })).filter(x => x.score > 0).sort((a, b) => b.score - a.score);

  const studentHits = isAdmin ? db.users.filter(u => {
    if (u.role === 'admin') return false;
    if (!kw) return true;
    return smartMatch(kw, [
      { text: u.name, weight: 3 }, { text: u.studentId, weight: 3 },
      { text: u.className, weight: 2 }, { text: u.dormitory, weight: 1 }, { text: u.phone, weight: 1 }
    ]) > 0;
  }) : [];

  const courseHits = !kw ? [] : (db.courses || DEFAULT_COURSES).map(c => ({
    c, score: smartMatch(kw, [
      { text: c.name, weight: 3 }, { text: c.teacher, weight: 2 },
      { text: c.room, weight: 2 }, { text: c.time, weight: 1 }
    ])
  })).filter(x => x.score > 0).sort((a, b) => b.score - a.score);

  const total = recordHits.length + articleHits.length + studentHits.length + courseHits.length;
  const tabs = [
    ['all', '全部', total],
    ['records', '打卡记录', recordHits.length],
    ['knowledge', '健康知识', articleHits.length]
  ];
  if (isAdmin) tabs.push(['students', '学生', studentHits.length]);
  tabs.push(['courses', '课程表', courseHits.length]);
  const tab = state.searchTab;
  const active = t => tab === t || (tab === 'all' && t === 'all');

  let resultHtml = '';
  if (tab === 'all' || tab === 'records') {
    const rows = recordHits.map(({ r, u }) => `<tr class="clickable-row" onclick="showRecordDetail('${r.id}')">
      <td>${hl(r.date, kw)}</td><td>${hl(u ? u.name : '-', kw)}</td><td>${hl(u ? u.className : '-', kw)}</td>
      <td>${hl(r.temperature, kw)} ℃</td><td><span class="badge ${r.health === '健康' ? 'ok' : 'bad'}">${hl(r.health, kw)}</span></td>
      <td>${hl(r.remark || '-', kw)}</td></tr>`).join('');
    resultHtml += `<div class="panel"><h2 class="panel-title">打卡记录 <span class="badge ok">${recordHits.length}</span></h2>
      <p class="panel-sub">按相关度与日期排序，点击行查看记录详情</p>
      <div class="table-wrap"><table><thead><tr><th>日期</th><th>姓名</th><th>班级</th><th>体温</th><th>健康状况</th><th>备注</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="6" class="empty">没有匹配的打卡记录</td></tr>'}</tbody></table></div></div>`;
  }
  if (tab === 'all' || tab === 'knowledge') {
    const cards = articleHits.map(({ a }) => `<div class="hit-card clickable" onclick="openArticleFromSearch('${a.id}')">
      <div class="hit-icon">${a.icon}</div><div class="hit-body"><div class="hit-title">${hl(a.title, kw)} <span class="badge">${hl(a.cat, kw)}</span></div>
      <div class="hit-desc">${hl(a.summary, kw)}</div></div><span class="hit-go">阅读 →</span></div>`).join('');
    resultHtml += `<div class="panel"><h2 class="panel-title">健康知识 <span class="badge ok">${articleHits.length}</span></h2>
      <p class="panel-sub">从 ${HEALTH_ARTICLES.length} 篇科普文章中匹配</p>
      <div class="hit-list">${cards || '<div class="empty">没有匹配的健康知识</div>'}</div></div>`;
  }
  if (isAdmin && (tab === 'all' || tab === 'students')) {
    const rows = studentHits.map(u => `<tr class="clickable-row" onclick="showUserDetail('${u.id}')">
      <td>${hl(u.name, kw)}</td><td>${hl(u.studentId, kw)}</td><td>${hl(u.className, kw)}</td>
      <td>${hl(u.dormitory || '-', kw)}</td><td>${hl(u.phone || '-', kw)}</td></tr>`).join('');
    resultHtml += `<div class="panel"><h2 class="panel-title">学生档案 <span class="badge ok">${studentHits.length}</span></h2>
      <p class="panel-sub">点击行查看学生打卡档案</p>
      <div class="table-wrap"><table><thead><tr><th>姓名</th><th>学号</th><th>班级</th><th>宿舍</th><th>手机号</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="5" class="empty">没有匹配的学生</td></tr>'}</tbody></table></div></div>`;
  }
  if (tab === 'all' || tab === 'courses') {
    const dayNames = ['周日','周一','周二','周三','周四','周五','周六'];
    const rows = courseHits.map(({ c }) => `<tr><td>${hl(c.name, kw)}</td><td>${hl(c.teacher, kw)}</td>
      <td>${hl(c.room, kw)}</td><td>${hl(c.time, kw)}</td><td>${dayNames[c.day] || c.day}</td></tr>`).join('');
    resultHtml += `<div class="panel"><h2 class="panel-title">课程表 <span class="badge ok">${courseHits.length}</span></h2>
      <p class="panel-sub">匹配的课程信息</p>
      <div class="table-wrap"><table><thead><tr><th>课程</th><th>教师</th><th>教室</th><th>时间</th><th>星期</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="5" class="empty">没有匹配的课程</td></tr>'}</tbody></table></div></div>`;
  }
  if (!total) {
    const suggest = HOT_SEARCHES.slice(0, 5).map(x => `<button class="btn btn-outline" style="margin:4px;" onclick="useSearchSuggest('${x}')">${x}</button>`).join('');
    resultHtml = `<div class="panel"><div class="empty" style="padding:30px;">
      <div style="font-size:16px;font-weight:700;margin-bottom:8px;">没有找到与「${escapeHtml(kw)}」相关的内容</div>
      <div style="color:var(--muted);">试试这些关键词，或在搜索框中换个说法：</div>
      <div style="margin-top:14px;">${suggest}</div></div></div>`;
  }

  const header = pageHeader('⌕', '智能搜索', kw ? `关键词「${escapeHtml(kw)}」· 找到 ${total} 条相关内容` : '输入关键词，搜索打卡记录、健康知识与学生信息',
    `<button class="btn btn-outline" onclick="goHome()">← 返回首页</button>`);
  renderShell(`${header}
    <div class="panel" style="margin-bottom:16px;">
      <div class="search-form-wrap">
        <input class="input" id="search-page-input" style="flex:1;" value="${escapeHtml(kw)}" placeholder="搜索姓名、班级、日期、体温、健康状况、知识文章…"
          onkeydown="if(event.key==='Enter'){toggleSearchSuggest(false);doSearchFromPage();}" onfocus="renderSearchSuggest()" oninput="renderSearchSuggest()" />
        <button class="btn btn-green" onclick="toggleSearchSuggest(false);doSearchFromPage()">搜索</button>
        <div class="search-suggest" id="search-suggest" style="display:none;"></div>
      </div>
      <div class="search-quick">${HOT_SEARCHES.map(x => `<button class="quick-chip" onclick="useSearchSuggest('${x}')">${x}</button>`).join('')}</div>
    </div>
    <div class="section-tabs">${tabs.map(([id, label, count]) => `<button class="section-tab ${active(id) ? 'active' : ''}" onclick="setSearchTab('${id}')">${label} ${count}</button>`).join('')}</div>
    ${resultHtml}`);
}
function doSearchFromPage() {
  const input = document.getElementById('search-page-input');
  state.searchKeyword = input ? input.value.trim() : '';
  pushSearchHistory(state.searchKeyword);
  render();
}
function openArticleFromSearch(id) {
  state.knowledgeSearch = HEALTH_ARTICLES.find(a => a.id === id)?.title || '';
  go('knowledge');
}

/* ============ 萌宠陪伴系统 ============ */
const PET_TYPES = [
  { id:'cat', emoji:'🐱', name:'橘猫', desc:'慵懒又治愈' },
  { id:'dog', emoji:'🐶', name:'柴犬', desc:'元气满满' },
  { id:'rabbit', emoji:'🐰', name:'兔子', desc:'温柔乖巧' },
  { id:'panda', emoji:'🐼', name:'熊猫', desc:'佛系躺平' },
  { id:'bear', emoji:'🐻', name:'小熊', desc:'可靠暖心' },
  { id:'fox', emoji:'🦊', name:'狐狸', desc:'聪明灵动' }
];
const PET_LEVELS = [
  { level:1, need:0, title:'初识伙伴', perk:'选择萌宠，开启陪伴' },
  { level:2, need:3, title:'装扮解锁', perk:'解锁帽子与蝴蝶结' },
  { level:3, need:7, title:'亲密互动', perk:'解锁喂食与围巾' },
  { level:4, need:15, title:'场景解锁', perk:'解锁眼镜与背景场景' },
  { level:5, need:30, title:'至尊伙伴', perk:'解锁皇冠与彩虹场景' }
];
const PET_OUTFITS = {
  hat: [
    { id:'', emoji:'', name:'不戴' },
    { id:'bow', emoji:'🎀', name:'蝴蝶结', level:2 },
    { id:'cap', emoji:'🧢', name:'棒球帽', level:2 },
    { id:'crown', emoji:'👑', name:'皇冠', level:5 }
  ],
  scarf: [
    { id:'', emoji:'', name:'不戴' },
    { id:'scarf', emoji:'🧣', name:'红围巾', level:3 },
    { id:'bowtie', emoji:'🦋', name:'蝴蝶领结', level:3 }
  ],
  glasses: [
    { id:'', emoji:'', name:'不戴' },
    { id:'glasses', emoji:'👓', name:'眼镜', level:4 },
    { id:'sunglass', emoji:'🕶', name:'墨镜', level:4 }
  ],
  bg: [
    { id:'', emoji:'', name:'默认' },
    { id:'grass', emoji:'🌿', name:'草地', level:4 },
    { id:'night', emoji:'🌙', name:'夜空', level:4 },
    { id:'rainbow', emoji:'🌈', name:'彩虹', level:5 }
  ]
};
function getMyPet() { return db.pets[currentUser().id] || null; }
function petProgressCount() {
  const u = currentUser();
  return u && u.role === 'admin' ? db.records.length : myRecords().length;
}
function petLevelInfo(count) {
  let info = PET_LEVELS[0];
  PET_LEVELS.forEach(l => { if (count >= l.need) info = l; });
  const next = PET_LEVELS.find(l => l.need > count);
  return { ...info, next };
}
function petStageHtml(pet, size = 'large') {
  if (!pet) return `<div class="pet-stage ${size} empty-pet"><span class="pet-main">🐾</span><span class="pet-empty-text">还没有选择萌宠</span></div>`;
  const t = PET_TYPES.find(x => x.id === pet.type) || PET_TYPES[0];
  const o = pet.outfit || {};
  const pick = (cat, id) => PET_OUTFITS[cat].find(x => x.id === id);
  const bg = pick('bg', o.bg);
  return `<div class="pet-stage ${size}">
    ${bg && bg.emoji ? `<span class="pet-bg">${bg.emoji}</span>` : ''}
    <span class="pet-main">${t.emoji}</span>
    ${o.hat ? `<span class="pet-acc hat">${pick('hat', o.hat).emoji}</span>` : ''}
    ${o.glasses ? `<span class="pet-acc glasses">${pick('glasses', o.glasses).emoji}</span>` : ''}
    ${o.scarf ? `<span class="pet-acc scarf">${pick('scarf', o.scarf).emoji}</span>` : ''}
  </div>`;
}
async function selectPetType(type) {
  const u = currentUser();
  const t = PET_TYPES.find(x => x.id === type);
  db.pets[u.id] = { type, name: t.name, outfit: { hat:'', scarf:'', glasses:'', bg:'' }, fed:0, petted:0, createdAt: new Date().toISOString() };
  if (!await saveDB(db)) return; toast(`已选择${t.name}，快给它起个名字吧`, 'success'); render();
}
function showPetNameForm() {
  const pet = getMyPet();
  showModal('给萌宠起名字', `
    <div class="form-group"><label class="form-label">昵称</label>
      <input class="input" id="pet-name-input" value="${escapeHtml(pet.name)}" maxlength="12" placeholder="最多 12 个字" />
    </div>
    <div class="form-actions"><button class="btn btn-green" onclick="renamePet()">保存昵称</button><button class="btn btn-outline" onclick="closeModal()">取消</button></div>`);
}
async function renamePet() {
  const name = document.getElementById('pet-name-input').value.trim();
  if (!name) { toast('请输入昵称', 'error'); return; }
  getMyPet().name = name;
  if (!await saveDB(db)) return; closeModal(); toast('昵称已更新', 'success'); render();
}
function setPetTab(tab) { state.petTab = tab; render(); }
async function toggleOutfit(event, cat, id) {
  const pet = getMyPet();
  const level = petLevelInfo(petProgressCount()).level;
  const item = PET_OUTFITS[cat].find(x => x.id === id);
  if (item.level && item.level > level) {
    showTipNear(event && event.currentTarget, `再打卡 ${PET_LEVELS[item.level-1].need - petProgressCount()} 次即可解锁「${item.name}」`);
    return;
  }
  pet.outfit[cat] = pet.outfit[cat] === id ? '' : id;
  if (!await saveDB(db)) return; render();
}
async function interactPet(action) {
  const pet = getMyPet();
  const level = petLevelInfo(petProgressCount()).level;
  if (action === 'feed' && level < 3) { feedPetClick(); return; }
  if (action === 'feed') { pet.fed = (pet.fed || 0) + 1; toast('🍖 萌宠吃得很开心！', 'success'); }
  else { pet.petted = (pet.petted || 0) + 1; toast('🤗 萌宠蹭了蹭你', 'success'); }
  if (!await saveDB(db)) return; render();
}
function feedPetClick(event) {
  const need = (PET_LEVELS.find(l => l.level === 3) || PET_LEVELS[2]).need;
  const rest = Math.max(1, need - petProgressCount());
  showTipNear(event && event.currentTarget, `🍖 喂食功能 Lv.3 解锁，再打卡 ${rest} 次即可开启～`);
}
/* ============ 萌宠拖拽 ============ */
let petDrag = null;
let petDragSuppressed = false;
function petPositions() {
  try { return JSON.parse(localStorage.getItem(PET_POS_KEY)) || {}; } catch (e) { return {}; }
}
function getPetPos(userId) { return petPositions()[userId] || null; }
function savePetPos(userId, pos) {
  const all = petPositions();
  all[userId] = pos;
  localStorage.setItem(PET_POS_KEY, JSON.stringify(all));
}
function clampPetPoint(left, top, el) {
  const w = el ? el.offsetWidth : 80;
  const h = el ? el.offsetHeight : 90;
  return {
    left: Math.max(6, Math.min(left, window.innerWidth - w - 6)),
    top: Math.max(6, Math.min(top, window.innerHeight - h - 6))
  };
}
function petFloatStyle(u) {
  const pos = getPetPos(u.id);
  if (!pos) return '';
  const p = clampPetPoint(pos.left, pos.top);
  return `left:${p.left}px;top:${p.top}px;right:auto;bottom:auto;`;
}
function startPetDrag(e) {
  if (e.button !== undefined && e.button !== 0) return;
  const el = e.currentTarget;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  petDrag = { id: e.pointerId, el, startX: e.clientX, startY: e.clientY, left: rect.left, top: rect.top, moved: false, user: currentUser() };
  el.classList.add('dragging');
  if (el.setPointerCapture) el.setPointerCapture(e.pointerId);
}
function movePetDrag(e) {
  if (!petDrag || e.pointerId !== petDrag.id) return;
  const dx = e.clientX - petDrag.startX;
  const dy = e.clientY - petDrag.startY;
  if (Math.abs(dx) > 4 || Math.abs(dy) > 4) petDrag.moved = true;
  const p = clampPetPoint(petDrag.left + dx, petDrag.top + dy, petDrag.el);
  petDrag.el.style.left = `${p.left}px`;
  petDrag.el.style.top = `${p.top}px`;
  petDrag.el.style.right = 'auto';
  petDrag.el.style.bottom = 'auto';
  petDrag.last = p;
  if (e.cancelable) e.preventDefault();
}
function endPetDrag(e) {
  if (!petDrag || e.pointerId !== petDrag.id) return;
  const { el, moved, last, user } = petDrag;
  el.classList.remove('dragging');
  if (el.releasePointerCapture) { try { el.releasePointerCapture(e.pointerId); } catch (err) {} }
  if (moved && user && last) savePetPos(user.id, last);
  if (moved) {
    petDragSuppressed = true;
    setTimeout(() => { petDragSuppressed = false; }, 350);
  }
  petDrag = null;
}
function petFloatTap(action) {
  if (petDragSuppressed) { petDragSuppressed = false; return; }
  if (action === 'pets') go('pets');
  else petFloatAction();
}

/* ============ 全局浮动萌宠挂件 ============ */
function petFloatHtml() {
  const u = currentUser();
  if (!u) return '';
  const pet = getMyPet();
  if (!pet) return `
    <div class="pet-float" style="${petFloatStyle(u)}" onpointerdown="startPetDrag(event)" onpointermove="movePetDrag(event)" onpointerup="endPetDrag(event)" onpointercancel="endPetDrag(event)" onclick="petFloatTap('pets')" title="拖动可移动位置，点击进入萌宠小屋">
      <div class="pet-bubble">领养一只萌宠，陪你一起打卡吧！</div>
      <div class="pet-float-body">🐾</div>
      <div class="pet-shadow"></div>
    </div>`;
  const t = PET_TYPES.find(x => x.id === pet.type) || PET_TYPES[0];
  const info = petLevelInfo(petProgressCount());
  const tip = u.role === 'admin'
    ? `${pet.name}陪你管理校园健康 · Lv.${info.level}`
    : (todayRecord(u.id)
      ? `今天已打卡，真棒！Lv.${info.level} ${info.title}`
      : `今天还没打卡哦，${pet.name}在等你～`);
  return `
    <div class="pet-float" style="${petFloatStyle(u)}" onpointerdown="startPetDrag(event)" onpointermove="movePetDrag(event)" onpointerup="endPetDrag(event)" onpointercancel="endPetDrag(event)" onclick="petFloatTap('interact')" title="拖动可移动位置，点击与${escapeHtml(pet.name)}互动">
      <div class="pet-bubble">${escapeHtml(tip)}</div>
      <div class="pet-float-body">${t.emoji}</div>
      <div class="pet-shadow"></div>
    </div>`;
}
function petFloatAction() {
  const pet = getMyPet();
  if (!pet) { go('pets'); return; }
  const body = document.querySelector('.pet-float-body');
  const bubble = document.getElementById('pet-bubble') || document.querySelector('.pet-bubble');
  if (!body) return;
  const acts = ['pet-jump', 'pet-wag', 'pet-spin'];
  const act = acts[Math.floor(Math.random() * acts.length)];
  acts.forEach(a => body.classList.remove(a));
  void body.offsetWidth;
  body.classList.add(act);
  setTimeout(() => body.classList.remove(act), 900);
  const lines = [
    '今天也要加油哦～',
    '陪你一起坚持健康打卡！',
    '记得多喝水、早点睡呀',
    '摸摸头，心情会不会变好？',
    `已经陪你打卡 ${petProgressCount()} 次啦！`,
    '点我可以在萌宠小屋解锁更多装扮'
  ];
  if (bubble) {
    bubble.style.animation = 'none';
    bubble.textContent = lines[Math.floor(Math.random() * lines.length)];
    bubble.classList.add('show');
    clearTimeout(window.__petBubbleTimer);
    window.__petBubbleTimer = setTimeout(() => bubble.classList.remove('show'), 2800);
  }
}
function renderPets() {
  const u = currentUser();
  const pet = getMyPet();
  const count = petProgressCount();
  const info = petLevelInfo(count);
  const header = pageHeader('🐾', '我的萌宠', '打卡解锁装扮与互动，让萌宠陪你坚持健康生活');
  if (!pet) {
    const cards = PET_TYPES.map(t => `
      <div class="pet-choice" onclick="selectPetType('${t.id}')">
        <span class="pet-choice-emoji">${t.emoji}</span>
        <strong>${t.name}</strong><span class="pet-choice-desc">${t.desc}</span>
      </div>`).join('');
    renderShell(header + `
      <div class="panel">
        <h2 class="panel-title">选择你的伙伴</h2>
        <p class="panel-sub">每位同学可以选择不同的萌宠，选择后可通过打卡解锁装扮</p>
        <div class="pet-choice-grid">${cards}</div>
      </div>`);
    return;
  }
  const t = PET_TYPES.find(x => x.id === pet.type) || PET_TYPES[0];
  const progress = info.next ? Math.min(100, Math.round((count - info.need) / (info.next.need - info.need) * 100)) : 100;
  const nextNeed = info.next ? info.next.need - count : 0;
  const intimacy = (pet.fed || 0) * 3 + (pet.petted || 0) * 2 + count;
  const stage = `
    <div class="panel pet-show-panel">
      <h2 class="panel-title">${escapeHtml(pet.name)} <span style="font-weight:400;color:var(--muted);font-size:12px;">Lv.${info.level} ${info.title}</span></h2>
      <p class="panel-sub">${t.name} · 已陪伴你完成 ${count} 次健康打卡</p>
      ${petStageHtml(pet)}
      <div class="pet-stage-foot">
        <button class="btn btn-outline" onclick="showPetNameForm()">✎ 改名字</button>
        <button class="btn btn-outline" onclick="interactPet('pet')">🤗 抚摸</button>
        <button class="btn btn-green ${info.level < 3 ? 'btn-locked' : ''}" onclick="${info.level < 3 ? 'feedPetClick(event)' : "interactPet('feed')"}" title="${info.level < 3 ? '点击查看解锁条件' : '给萌宠喂食'}">🍖 喂食 ${info.level < 3 ? '🔒' : ''}</button>
      </div>
      <div class="pet-stats">
        <div><b>${intimacy}</b><span>亲密度</span></div>
        <div><b>${pet.fed || 0}</b><span>喂食次数</span></div>
        <div><b>${pet.petted || 0}</b><span>抚摸次数</span></div>
      </div>
    </div>`;
  const progressPanel = `
    <div class="panel">
      <h2 class="panel-title">成长进度</h2>
      <p class="panel-sub">打卡越多，解锁越多</p>
      <div class="pet-level-badge">Lv.${info.level} · ${info.title}</div>
      <div class="bar-track" style="height:10px;"><div class="bar-fill" style="width:${progress}%"></div></div>
      <div class="pet-progress-text">${info.next ? `再打卡 <b>${nextNeed}</b> 次解锁「${info.next.title}」· ${info.next.perk}` : '已解锁全部功能，你是真正的健康达人！'}</div>
      <div class="pet-level-list">
        ${PET_LEVELS.map(l => `<div class="pet-level-row ${l.level <= info.level ? 'done' : ''}"><span>Lv.${l.level}</span><b>${l.title}</b><small>${l.need} 次打卡</small></div>`).join('')}
      </div>
    </div>`;
  const outfitTabs = `
    <div class="section-tabs">
      ${Object.keys(PET_OUTFITS).map(cat => `<button class="section-tab ${state.petTab === cat ? 'active' : ''}" onclick="setPetTab('${cat}')">${{hat:'帽子',scarf:'围巾',glasses:'眼镜',bg:'场景'}[cat]}</button>`).join('')}
    </div>`;
  const items = PET_OUTFITS[state.petTab].map(item => {
    const locked = item.level && item.level > info.level;
    const active = pet.outfit[state.petTab] === item.id;
    return `<button class="outfit-item ${active ? 'active' : ''} ${locked ? 'locked' : ''}" onclick="toggleOutfit(event, '${state.petTab}', '${item.id}')">
      <span class="outfit-emoji">${locked ? '🔒' : (item.emoji || '➖')}</span>
      <span class="outfit-name">${item.name}</span>
      <small>${locked ? `Lv.${item.level} 解锁` : active ? '使用中' : '点击穿戴'}</small>
    </button>`;
  }).join('');
  const outfitPanel = `
    <div class="panel">
      <h2 class="panel-title">萌宠装扮</h2><p class="panel-sub">已解锁的装扮可自由搭配，再次点击可取消</p>
      ${outfitTabs}
      <div class="outfit-grid">${items}</div>
    </div>`;
  renderShell(header + `<div class="panel-row">${stage}${progressPanel}</div>` + outfitPanel);
}

/* ============ 学生功能：异常预警 ============ */
function renderAlerts() {
  const u = currentUser();
  const recs = myRecords();
  const alerts = [];
  recs.forEach(r => {
    if (r.temperature > 37.3) alerts.push({ level: 'danger', type: '体温偏高', date: r.date, detail: `${r.temperature} ℃ · 超过 37.3℃`, rec: r });
    if (r.health !== '健康') alerts.push({ level: 'warn', type: '健康状态异常', date: r.date, detail: r.health, rec: r });
    if (r.symptoms && r.symptoms.length) alerts.push({ level: 'danger', type: '症状上报', date: r.date, detail: r.symptoms.join('、'), rec: r });
    if (r.sleep && sleepHours(r.sleep) < 7) alerts.push({ level: 'warn', type: '睡眠不足', date: r.date, detail: r.sleep, rec: r });
    if (['低落','焦虑'].includes(r.mood)) alerts.push({ level: 'warn', type: '心情状态不佳', date: r.date, detail: r.mood, rec: r });
  });
  alerts.sort((a,b) => b.date.localeCompare(a.date));
  const month = today().slice(0, 7);
  const monthCount = alerts.filter(a => a.date.startsWith(month)).length;
  const dangerCount = alerts.filter(a => a.level === 'danger').length;
  const header = pageHeader('⚠️', '异常预警', '根据每日打卡数据自动识别健康风险，及时提醒自己', `<button class="btn btn-green" onclick="focusCheckinForm()">去打卡</button>`);
  const tiles = `
    <div class="card-row">
      <div class="tile"><div class="tile-head"><span class="tile-label">累计预警</span><span class="tile-icon olive">⚠️</span></div><div class="tile-value">${alerts.length} <small>条</small></div></div>
      <div class="tile"><div class="tile-head"><span class="tile-label">本月预警</span><span class="tile-icon blue">📅</span></div><div class="tile-value">${monthCount} <small>条</small></div></div>
      <div class="tile"><div class="tile-head"><span class="tile-label">重点提醒</span><span class="tile-icon green">!</span></div><div class="tile-value" style="color:${dangerCount ? 'var(--danger)' : 'var(--asparagus-dark)'}">${dangerCount} <small>条</small></div></div>
    </div>`;
  const cards = alerts.slice(0, 20).map(a => `
    <div class="alert-card ${a.level}">
      <div class="alert-icon">${a.level === 'danger' ? '🚨' : '⚠️'}</div>
      <div class="alert-info">
        <div class="alert-head"><strong>${a.type}</strong><span class="badge ${a.level === 'danger' ? 'bad' : 'warn'}">${a.level === 'danger' ? '重点' : '关注'}</span></div>
        <div class="alert-detail">${escapeHtml(a.detail)}</div>
        <div class="alert-date">${a.date} · 来自当日健康打卡</div>
      </div>
      <button class="btn btn-outline" onclick="showRecordDetail('${a.rec.id}')">查看记录</button>
    </div>`).join('');
  const rules = `
    <div class="panel">
      <h2 class="panel-title">预警规则说明</h2><p class="panel-sub">以下情况会自动生成预警</p>
      <div class="tip-list">
        <div class="tip-item">🌡 <b>体温超过 37.3℃</b><span>可能存在发热，建议复测并及时就医报备。</span></div>
        <div class="tip-item">🩺 <b>健康状况非「健康」或上报症状</b><span>咳嗽、乏力等症状会出现在重点提醒中。</span></div>
        <div class="tip-item">🌙 <b>睡眠少于 7 小时</b><span>长期睡眠不足会影响免疫力与学习效率。</span></div>
        <div class="tip-item">😔 <b>心情低落或焦虑</b><span>可以试试知识库里的情绪调节方法，必要时寻求老师帮助。</span></div>
      </div>
    </div>`;
  renderShell(header + tiles + `
    <div class="panel">
      <h2 class="panel-title">预警列表 <span style="font-weight:400;color:var(--muted);font-size:12px;">共 ${alerts.length} 条</span></h2>
      <p class="panel-sub">点击「查看记录」了解当日完整打卡信息</p>
      <div class="alert-list">${cards || '<div class="empty">✅ 太棒了，目前没有异常预警，请继续保持！</div>'}</div>
    </div>` + rules);
}

/* ============ 学生功能：健康知识库 ============ */
const HEALTH_ARTICLES = [
  { id:'k1', cat:'作息睡眠', icon:'🌙', title:'大学生如何保持规律作息', summary:'熬夜不是努力的证明，稳定生物钟才是效率的关键。', content:'很多同学习惯凌晨一两点睡觉，第二天上午的课程几乎听不进去。长期睡眠紊乱会影响记忆力、情绪和免疫力。\n\n建议固定起床时间比固定入睡时间更重要，即使周末也不要相差超过一小时。睡前 30 分钟放下手机，用阅读或拉伸代替刷短视频。\n\n如果必须熬夜，第二天午休 20-30 分钟即可，不要长时间补觉打乱节律。' },
  { id:'k2', cat:'作息睡眠', icon:'⏰', title:'熬夜后如何科学补觉', summary:'补觉不等于一觉睡到下午，方法不对反而更累。', content:'熬夜后第二天，很多人一觉睡到中午，结果晚上更清醒，恶性循环。\n\n正确的做法是：保持正常起床时间，中午安排 20-30 分钟小睡，晚上提前 30-60 分钟入睡。\n\n同时补充水分和适量蛋白质，避免靠大量咖啡因硬撑。' },
  { id:'k3', cat:'饮食营养', icon:'🍚', title:'食堂怎么吃更健康', summary:'不用节食，也能在食堂搭配出营养均衡的一餐。', content:'一个简单原则：主食一拳、蛋白质一掌、蔬菜两拳。\n\n打饭时优先选择蒸煮类菜品，少选油炸和重油重盐的窗口。可以把青菜和肉类分开打，控制油脂摄入。\n\n早餐别跳过，鸡蛋加牛奶加全麦食品是便捷组合。' },
  { id:'k4', cat:'饮食营养', icon:'💧', title:'每天喝够水的 6 个技巧', summary:'别等口渴才喝水，口渴时身体已经轻度缺水。', content:'准备一个固定水杯放在桌面，视觉提醒最容易坚持。\n\n晨起一杯温水，课间少量多次，运动后额外补充。\n\n少喝含糖饮料，奶茶可以偶尔喝，但不要替代日常饮水。一般以尿液呈淡黄色为饮水充足的标准。' },
  { id:'k5', cat:'运动健康', icon:'🏃', title:'碎片化运动指南', summary:'没时间去健身房？课间和宿舍也能完成有效运动。', content:'每天累计 30 分钟中等强度运动即可带来明显健康收益。\n\n课间爬两层楼梯、课后绕操场快走两圈、睡前在宿舍做一组深蹲和拉伸，都是可行的方式。\n\n关键是找到自己喜欢、能坚持的形式，而不是追求高强度。' },
  { id:'k6', cat:'运动健康', icon:'🦵', title:'跑步前后要注意什么', summary:'跑前热身、跑后拉伸，避免运动损伤。', content:'跑前做 5 分钟动态热身：高抬腿、开合跳、踝关节绕环。\n\n跑后做静态拉伸，重点放松小腿和大腿前侧，每个动作保持 20-30 秒。\n\n刚开始跑步建议走跑结合，每周增量不超过 10%，膝盖不适时及时休息。' },
  { id:'k7', cat:'心理健康', icon:'😌', title:'如何缓解考试焦虑', summary:'适度紧张有助发挥，过度焦虑才需要调节。', content:'把「我一定会挂」换成「我尽力答好每一题」，认知调整往往比硬扛更有效。\n\n考试前做 3 组深呼吸：吸气 4 秒、屏住 4 秒、呼气 6 秒，可以快速降低心率。\n\n平时按计划复习、保证睡眠，比考前通宵更有助于发挥。' },
  { id:'k8', cat:'心理健康', icon:'💬', title:'情绪低落时可以尝试的 5 件事', summary:'情绪没有对错，重要的是找到适合自己的出口。', content:'和朋友聊聊天，哪怕只是吐槽十分钟；出门晒太阳走一走；听一首喜欢的歌；写下此刻的想法；做一件很小的、能完成的事。\n\n如果低落持续两周以上，影响睡眠和上课，建议主动联系辅导员或学校心理中心，寻求帮助是勇敢的表现。' },
  { id:'k9', cat:'疾病预防', icon:'🤧', title:'感冒高发季如何保护自己', summary:'宿舍和教室是人员密集场所，预防比治疗更重要。', content:'勤洗手、常通风，宿舍每天开窗 2 次每次 15 分钟。\n\n注意保暖，出汗后及时更换衣物，不要对着空调直吹。\n\n出现发热咳嗽时及时佩戴口罩、上报健康打卡，并尽快就医，避免带病上课传染他人。' },
  { id:'k10', cat:'疾病预防', icon:'🌡', title:'体温测量的正确方法', summary:'测量方式不对，数据就会失真。', content:'使用水银体温计需测量腋下 5-10 分钟，测量前擦干腋窝，手臂夹紧。\n\n电子体温计按说明书操作，听到提示音后再读数。剧烈运动、喝热水后应休息 30 分钟再测。\n\n腋温超过 37.3℃ 视为发热，建议复测一次并在打卡中如实上报。' }
];

/* ============ AI 健康助手 ============ */
function aiBigrams(text) {
  const t = String(text || '').replace(/[^\u4e00-\u9fa5a-z0-9]/gi, '').toLowerCase();
  const out = [];
  for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2));
  return out;
}
function aiAnswer(question) {
  const q = String(question || '').trim();
  if (!q) return '请输入你想咨询的健康问题。';

  if (/我的|本人|我最近|我个人/.test(q) && /健康|打卡|体温|状态|情况|记录/.test(q)) {
    const recs = myRecords();
    if (!recs.length) return '你目前还没有健康打卡记录。先完成一次今日打卡，我就能根据你的记录给出个性化建议。';
    const last = recs[0];
    const abnormal = recs.filter(r => r.temperature > 37.3 || r.health !== '健康' || (r.symptoms && r.symptoms.length)).length;
    const symptomText = last.symptoms && last.symptoms.length ? `，症状：${last.symptoms.join('、')}` : '';
    return `你最近一次打卡是 ${last.date}：体温 ${last.temperature}℃，健康状况「${last.health}」${symptomText}。\n\n近 ${recs.length} 次打卡中有 ${abnormal} 次异常。` + (abnormal
      ? '\n\n建议继续观察体温和症状变化，多喝水、保证休息；如果不适持续，请及时联系辅导员或校医院。'
      : '\n\n整体状态不错，继续保持规律作息和适度运动！');
  }
  if (/发烧|发热|体温|37\.3|低烧|高烧/.test(q)) {
    return '腋温超过 37.3℃ 一般视为发热。建议先安静休息 30 分钟后复测一次，同时多喝水、物理降温。\n\n如果体温持续升高、超过 38.5℃，或伴有明显咳嗽、乏力、呼吸困难，请及时到校医院就诊，并在健康打卡中如实上报。';
  }
  if (/感冒|咳嗽|流感|鼻塞|咽痛/.test(q)) {
    return '宿舍和教室人员密集，感冒高发季要勤洗手、常通风，每天开窗 2 次、每次 15 分钟。\n\n出现发热咳嗽时建议佩戴口罩、避免带病上课，并及时上报健康打卡。症状明显时尽快就医，不要自行乱用药。';
  }
  if (/熬夜|睡眠|失眠|作息|困|睡不着/.test(q)) {
    return '固定起床时间比固定入睡时间更重要，周末也不要相差超过 1 小时。睡前 30 分钟放下手机，可以用阅读或拉伸代替刷短视频。\n\n如果已经熬夜，第二天午休 20-30 分钟即可，不要一觉睡到下午打乱生物钟。';
  }
  if (/焦虑|压力|心情|情绪|低落|紧张|考试/.test(q)) {
    return '适度紧张有助于发挥，过度焦虑才需要调节。试试 4-4-6 呼吸法：吸气 4 秒、屏住 4 秒、呼气 6 秒，重复 3 组。\n\n把「我一定会挂」换成「我尽力答好每一题」也很有帮助。如果低落持续两周以上并影响上课睡眠，建议联系辅导员或学校心理中心。';
  }
  if (/运动|跑步|健身|锻炼|减肥/.test(q)) {
    return '大学生每天累计 30 分钟中等强度运动就有明显收益。没时间去健身房，可以课间爬楼梯、课后绕操场快走、睡前做一组深蹲和拉伸。\n\n跑步前做 5 分钟动态热身，跑后静态拉伸 20-30 秒，每周增量不要超过 10%。';
  }
  if (/喝水|饮水|口渴|奶茶|饮料/.test(q)) {
    return '别等口渴才喝水，口渴时身体已经轻度缺水。建议准备一个固定水杯放在桌面，晨起一杯温水，课间少量多次。\n\n少喝含糖饮料，奶茶可以偶尔喝但不要替代日常饮水。尿液呈淡黄色通常是饮水充足的表现。';
  }
  if (/食堂|饮食|吃饭|早餐|营养|外卖/.test(q)) {
    return '食堂搭配记住一个简单原则：主食一拳、蛋白质一掌、蔬菜两拳。优先选择蒸煮类菜品，少选油炸和重油重盐窗口。\n\n早餐别跳过，鸡蛋加牛奶加全麦食品就是便捷组合。点外卖时也尽量搭配一份蔬菜。';
  }
  if (/心理|咨询|辅导员|求助/.test(q)) {
    return '遇到持续的情绪困扰时，主动求助是勇敢的表现。你可以联系辅导员、学校心理中心，或和信任的朋友聊聊。\n\n如果出现伤害自己的想法，请立即联系身边同学、辅导员或当地紧急求助电话。';
  }

  const grams = aiBigrams(q);
  let best = null;
  let bestScore = 0;
  HEALTH_ARTICLES.forEach(a => {
    const hay = aiBigrams(a.title + a.summary + a.content);
    const score = grams.reduce((n, g) => n + (hay.includes(g) ? 1 : 0), 0);
    if (score > bestScore) { bestScore = score; best = a; }
  });
  if (best && bestScore >= 2) {
    const firstPara = best.content.split('\n\n')[0];
    return `我在健康知识库里找到一篇很相关的内容《${best.title}》：\n\n${best.summary}\n\n${firstPara}\n\n你可以到「知识」板块阅读完整文章。`;
  }
  return '我可以回答大学生常见的健康问题，比如感冒发烧、熬夜作息、考试焦虑、食堂饮食、运动损伤、饮水睡眠等。\n\n你也可以直接问我「我的健康状态怎么样」，我会结合你的打卡记录来分析。';
}
function scrollAIMessages() {
  const box = document.querySelector('.ai-messages');
  if (box) box.scrollTop = box.scrollHeight;
}
function toggleAIPanel() {
  if (aiDragSuppressed) { aiDragSuppressed = false; return; }
  aiOpen.value = !aiOpen.value;
  if (aiOpen.value) nextTick(scrollAIMessages);
}
function closeAIPanel() { aiOpen.value = false; }
function sendAIQuestion(payload) {
  const text = typeof payload === 'string' ? payload : aiInput.value;
  const q = String(text || '').trim();
  if (!q) return;
  aiMessages.value.push({ role: 'user', text: q });
  aiInput.value = '';
  nextTick(scrollAIMessages);
  setTimeout(() => {
    aiMessages.value.push({ role: 'ai', text: aiAnswer(q) });
    nextTick(scrollAIMessages);
  }, 420);
}
function askQuick(q) { sendAIQuestion(q); }

/* ============ AI 助手拖拽 ============ */
function clampAIPoint(left, top, el) {
  const w = aiOpen.value ? Math.min(400, window.innerWidth - 12) : (el ? el.offsetWidth : 140);
  const h = aiOpen.value ? Math.min(600, window.innerHeight - 12) : (el ? el.offsetHeight : 52);
  return {
    left: Math.max(6, Math.min(left, window.innerWidth - w - 6)),
    top: Math.max(6, Math.min(top, window.innerHeight - h - 6))
  };
}
function aiWidgetStyle() {
  if (!aiPos.value) return {};
  const p = clampAIPoint(aiPos.value.left, aiPos.value.top);
  return { left: `${p.left}px`, top: `${p.top}px`, bottom: 'auto', right: 'auto' };
}
function aiWidgetClass() {
  if (!aiPos.value) return {};
  const panelH = Math.min(520, window.innerHeight - 110);
  return { below: aiPos.value.top + 58 + panelH <= window.innerHeight - 6 };
}
function startAIDrag(e) {
  if (e.button !== undefined && e.button !== 0) return;
  const widget = e.currentTarget.closest('.ai-widget');
  if (!widget) return;
  const rect = widget.getBoundingClientRect();
  aiDrag = {
    id: e.pointerId,
    widget,
    startX: e.clientX,
    startY: e.clientY,
    left: aiPos.value ? aiPos.value.left : rect.left,
    top: aiPos.value ? aiPos.value.top : rect.top,
    moved: false
  };
  widget.classList.add('dragging');
}
function moveAIDrag(e) {
  if (!aiDrag || e.pointerId !== aiDrag.id) return;
  const dx = e.clientX - aiDrag.startX;
  const dy = e.clientY - aiDrag.startY;
  if (!aiDrag.moved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
    aiDrag.moved = true;
    if (aiDrag.widget.setPointerCapture) aiDrag.widget.setPointerCapture(e.pointerId);
  }
  if (aiDrag.moved) aiPos.value = clampAIPoint(aiDrag.left + dx, aiDrag.top + dy, aiDrag.widget);
  if (e.cancelable) e.preventDefault();
}
function endAIDrag(e) {
  if (!aiDrag || e.pointerId !== aiDrag.id) return;
  const { widget, moved } = aiDrag;
  widget.classList.remove('dragging');
  if (widget.releasePointerCapture) { try { widget.releasePointerCapture(e.pointerId); } catch (err) {} }
  if (moved) {
    localStorage.setItem(AI_POS_KEY, JSON.stringify(aiPos.value));
    aiDragSuppressed = true;
    setTimeout(() => { aiDragSuppressed = false; }, 350);
  }
  aiDrag = null;
}

function setKnowledgeCat(c) { state.knowledgeCat = c; render(); }
function doKnowledgeSearch() {
  const el = document.getElementById('knowledge-search');
  state.knowledgeSearch = el ? el.value.trim() : '';
  render();
}
async function toggleBookmark(id) {
  if (!requireStudent('收藏健康知识')) return;
  const i = db.bookmarks.indexOf(id);
  if (i >= 0) db.bookmarks.splice(i, 1);
  else db.bookmarks.push(id);
  if (!await saveDB(db)) return;
  toast(i >= 0 ? '已取消收藏' : '已收藏', 'success');
  render();
}
function showArticle(id) {
  const a = HEALTH_ARTICLES.find(x => x.id === id);
  if (!a) return;
  const faved = db.bookmarks.includes(id);
  showModal(`${a.icon} ${a.title}`, `
    <div class="article-meta"><span class="badge info">${a.cat}</span><span>${faved ? '已收藏' : '未收藏'}</span></div>
    <div class="article-content">${escapeHtml(a.content)}</div>
    <div class="form-actions">
      <button class="btn btn-outline" onclick="toggleBookmark('${id}')">${faved ? '取消收藏' : '收藏文章'}</button>
      <button class="btn btn-outline" onclick="closeModal()">关闭</button>
    </div>`);
}
function renderKnowledge() {
  const cats = ['全部', '作息睡眠', '饮食营养', '运动健康', '心理健康', '疾病预防'];
  const kw = state.knowledgeSearch.toLowerCase();
  const list = HEALTH_ARTICLES.filter(a => {
    if (state.knowledgeCat !== '全部' && a.cat !== state.knowledgeCat) return false;
    if (kw && !(a.title + a.summary + a.cat).toLowerCase().includes(kw)) return false;
    return true;
  });
  const header = pageHeader('📚', '健康知识库', '校园健康科普，随手查、随时学', `<span class="date-pill">${HEALTH_ARTICLES.length} 篇内容</span>`);
  const toolbar = `
    <div class="panel">
      <div class="knowledge-bar">
        <div class="knowledge-search">
          <input class="input" id="knowledge-search" value="${escapeHtml(state.knowledgeSearch)}" placeholder="搜索健康知识，如：睡眠、感冒、焦虑" onkeydown="if(event.key==='Enter')doKnowledgeSearch()" />
          <button class="btn btn-green" onclick="doKnowledgeSearch()">搜索</button>
        </div>
        <div class="cat-tabs">
          ${cats.map(c => `<button class="cat-chip ${state.knowledgeCat === c ? 'active' : ''}" onclick="setKnowledgeCat('${c}')">${c}</button>`).join('')}
        </div>
      </div>
      <div class="knowledge-count">找到 ${list.length} 篇 · 已收藏 ${db.bookmarks.length} 篇</div>
    </div>`;
  const cards = list.map(a => {
    const faved = db.bookmarks.includes(a.id);
    return `<div class="article-card" onclick="showArticle('${a.id}')">
      <div class="article-top"><span class="article-icon">${a.icon}</span><button class="bookmark ${faved ? 'active' : ''}" onclick="event.stopPropagation();toggleBookmark('${a.id}')" title="${faved ? '取消收藏' : '收藏'}">${faved ? '★' : '☆'}</button></div>
      <div class="article-cat">${a.cat}</div>
      <h3>${a.title}</h3>
      <p>${a.summary}</p>
      <div class="article-more">阅读全文 →</div>
    </div>`;
  }).join('');
  renderShell(header + toolbar + `
    <div class="article-grid">${cards || '<div class="empty">没有找到匹配的健康知识，换个关键词试试</div>'}</div>`);
}

/* ============ 学生功能：饮食记录 ============ */
function renderMeals() {
  const u = currentUser();
  const mine = db.meals.filter(m => m.userId === u.id).sort((a,b) => b.date.localeCompare(a.date));
  const todayMeal = mine.find(m => m.date === today());
  const week = mine.slice(0, 7);
  const avgWater = week.length ? Math.round(week.reduce((s,m) => s + (m.water || 0), 0) / week.length) : 0;
  const fruitRate = week.length ? Math.round(week.filter(m => m.fruit).length / week.length * 100) : 0;
  const header = pageHeader('🍽', '饮食记录', '记录三餐与饮水，养成健康的饮食习惯');
  const tiles = `
    <div class="card-row">
      <div class="tile"><div class="tile-head"><span class="tile-label">记录天数</span><span class="tile-icon olive">📅</span></div><div class="tile-value">${mine.length} <small>天</small></div><div class="tile-foot">坚持记录就是进步</div></div>
      <div class="tile"><div class="tile-head"><span class="tile-label">平均饮水</span><span class="tile-icon blue">💧</span></div><div class="tile-value">${avgWater} <small>杯</small></div><div class="tile-foot">建议每天 6-8 杯</div></div>
      <div class="tile"><div class="tile-head"><span class="tile-label">果蔬达标率</span><span class="tile-icon green">🥬</span></div><div class="tile-value">${fruitRate}<small>%</small></div><div class="tile-foot">最近 7 天摄入果蔬比例</div></div>
    </div>`;
  const form = `
    <div class="panel">
      <h2 class="panel-title">${todayMeal ? '今日饮食已记录' : '记录今日饮食'}</h2>
      <p class="panel-sub">${todayMeal ? '再次提交会更新今天的记录' : '简单填写三餐情况，帮助了解自己的饮食习惯'}</p>
      <div class="form-grid">
        <div class="form-group"><label class="form-label">早餐</label><input class="input" id="meal-breakfast" placeholder="例如：食堂包子 + 豆浆" value="${escapeHtml(todayMeal ? todayMeal.breakfast : '')}" /></div>
        <div class="form-group"><label class="form-label">午餐</label><input class="input" id="meal-lunch" placeholder="例如：米饭、番茄炒蛋、青菜" value="${escapeHtml(todayMeal ? todayMeal.lunch : '')}" /></div>
        <div class="form-group"><label class="form-label">晚餐</label><input class="input" id="meal-dinner" placeholder="例如：面条、凉拌黄瓜" value="${escapeHtml(todayMeal ? todayMeal.dinner : '')}" /></div>
        <div class="form-group"><label class="form-label">饮水（杯）</label><input class="input" id="meal-water" type="number" min="0" max="20" placeholder="例如 6" value="${todayMeal ? todayMeal.water : ''}" /></div>
        <div class="form-group"><label class="form-label">是否吃外卖</label>
          <select class="select" id="meal-takeout"><option value="否" ${todayMeal && todayMeal.takeout === '否' ? 'selected' : ''}>否，食堂/自炊</option><option value="是" ${todayMeal && todayMeal.takeout === '是' ? 'selected' : ''}>是</option></select>
        </div>
        <div class="form-group"><label class="form-label">果蔬摄入</label>
          <label class="check-line"><input type="checkbox" id="meal-fruit" ${todayMeal && todayMeal.fruit ? 'checked' : ''} /> 今天吃了水果或蔬菜</label>
        </div>
      </div>
      <div class="form-actions"><button class="btn btn-green" onclick="saveMeal()">${todayMeal ? '更新今日记录' : '保存饮食记录'}</button></div>
    </div>`;
  const tips = `
    <div class="panel">
      <h2 class="panel-title">健康小贴士</h2><p class="panel-sub">给大学生的小建议</p>
      <div class="tip-list">
        <div class="tip-item">🥣 <b>按时吃早餐</b><span>上午第一节课的能量来源，别让空腹影响专注力。</span></div>
        <div class="tip-item">🥦 <b>每天一份果蔬</b><span>食堂打饭时多加一份青菜，比零食更抗饿。</span></div>
        <div class="tip-item">💧 <b>少喝含糖饮料</b><span>用白开水替代奶茶，每天 6-8 杯刚刚好。</span></div>
        <div class="tip-item">🍜 <b>外卖别太频繁</b><span>高油高盐容易犯困，每周尽量控制在 3 次以内。</span></div>
      </div>
    </div>`;
  const rows = mine.slice(0, 8).map(m => `<tr>
    <td>${m.date}</td><td>${escapeHtml(m.breakfast || '-')}</td><td>${escapeHtml(m.lunch || '-')}</td>
    <td>${escapeHtml(m.dinner || '-')}</td><td>${m.water || 0} 杯</td><td>${m.fruit ? '<span class="badge ok">已摄入</span>' : '<span class="badge warn">未摄入</span>'}</td>
    </tr>`).join('');
  renderShell(header + tiles + `<div class="panel-row">${form}${tips}</div>
    <div class="panel">
      <h2 class="panel-title">近期饮食记录</h2><p class="panel-sub">共 ${mine.length} 条</p>
      <div class="table-wrap"><table>
        <thead><tr><th>日期</th><th>早餐</th><th>午餐</th><th>晚餐</th><th>饮水</th><th>果蔬</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="6" class="empty">暂无饮食记录，先保存今天的饮食吧</td></tr>'}</tbody>
      </table></div>
    </div>`);
}
async function saveMeal() {
  if (!requireStudent('保存饮食记录')) return;
  const u = currentUser();
  const data = {
    breakfast: document.getElementById('meal-breakfast').value.trim(),
    lunch: document.getElementById('meal-lunch').value.trim(),
    dinner: document.getElementById('meal-dinner').value.trim(),
    water: parseFloat(document.getElementById('meal-water').value) || 0,
    takeout: document.getElementById('meal-takeout').value,
    fruit: document.getElementById('meal-fruit').checked
  };
  if (!data.breakfast && !data.lunch && !data.dinner) { toast('请至少填写一餐内容', 'error'); return; }
  const exist = db.meals.find(m => m.userId === u.id && m.date === today());
  if (exist) Object.assign(exist, data);
  else db.meals.push({ id: 'm' + Date.now(), userId: u.id, date: today(), ...data, createdAt: new Date().toISOString() });
  if (!await saveDB(db)) return; toast(exist ? '今日饮食已更新' : '饮食记录已保存', 'success'); render();
}

/* ============ 学生功能：运动打卡 ============ */
function renderWorkouts() {
  const u = currentUser();
  const mine = db.workouts.filter(w => w.userId === u.id).sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  const todayMin = mine.filter(w => w.date === today()).reduce((s,w) => s + (w.minutes || 0), 0);
  const goal = 30;
  const pct = Math.min(100, Math.round(todayMin / goal * 100));
  const header = pageHeader('🏃', '运动打卡', '记录每一次运动，向每日 30 分钟目标迈进', `<span class="date-pill">◷ ${today()}</span>`);
  const goalPanel = `
    <div class="panel">
      <h2 class="panel-title">今日运动目标</h2>
      <p class="panel-sub">目标 ${goal} 分钟 · 已完成 ${todayMin} 分钟</p>
      <div class="goal-ring" style="--pct:${pct}">
        <div class="goal-inner"><b>${todayMin}</b><span>/ ${goal} 分钟</span></div>
      </div>
      <div class="goal-hint">${pct >= 100 ? '🎉 今日目标已达成，继续保持！' : `还差 ${goal - todayMin} 分钟达成目标，去操场走走吧`}</div>
    </div>`;
  const form = `
    <div class="panel">
      <h2 class="panel-title">记录运动</h2><p class="panel-sub">支持一天多次记录，自动累计时长</p>
      <div class="form-grid">
        <div class="form-group"><label class="form-label">运动类型</label>
          <select class="select" id="workout-type"><option value="跑步">🏃 跑步</option><option value="健身">💪 健身</option><option value="球类">🏀 球类</option><option value="骑行">🚴 骑行</option><option value="步行">🚶 步行</option><option value="其他">✨ 其他</option></select>
        </div>
        <div class="form-group"><label class="form-label">时长（分钟）<span class="req">*</span></label><input class="input" id="workout-minutes" type="number" min="1" max="600" placeholder="例如 30" /></div>
        <div class="form-group"><label class="form-label">步数（可选）</label><input class="input" id="workout-steps" type="number" min="0" placeholder="例如 6000" /></div>
        <div class="form-group"><label class="form-label">备注</label><input class="input" id="workout-note" placeholder="例如：操场慢跑" /></div>
      </div>
      <div class="form-actions"><button class="btn btn-green" onclick="saveWorkout()">保存运动记录</button></div>
    </div>`;
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i));
    const key = dateStr(d);
    const min = mine.filter(w => w.date === key).reduce((s,w) => s + (w.minutes || 0), 0);
    return { label: key.slice(5), min };
  });
  const W = 520, H = 170, P = 28;
  const bars = days.map((d, i) => {
    const h = Math.min(d.min, 120) / 120 * (H - 2 * P);
    const x = P + i * (W - 2 * P) / 7 + 12;
    return `<rect x="${x}" y="${H-P-h}" width="30" height="${Math.max(h, 2)}" rx="5" fill="${d.min >= 30 ? '#769365' : '#749AB2'}"/>
            <text x="${x+15}" y="${H-P-h-6}" font-size="10" fill="#42423A" text-anchor="middle">${d.min || ''}</text>
            <text x="${x+15}" y="${H-8}" font-size="10" fill="#9a9d94" text-anchor="middle">${d.label}</text>`;
  }).join('');
  const chart = `<div class="panel"><h2 class="panel-title">近 7 天运动时长</h2><p class="panel-sub">绿色代表当天达成 30 分钟目标</p>
    <div class="chart-wrap"><svg viewBox="0 0 ${W} ${H}"><line x1="${P}" y1="${H-P}" x2="${W-P}" y2="${H-P}" stroke="#e7e9e3"/>${bars}</svg></div></div>`;
  const rows = mine.slice(0, 8).map(w => `<tr>
    <td>${w.date}</td><td>${escapeHtml(w.type)}</td><td>${w.minutes} 分钟</td><td>${w.steps || '--'}</td><td>${w.calories || 0} kcal</td><td>${escapeHtml(w.note || '-')}</td>
    </tr>`).join('');
  renderShell(header + `<div class="panel-row">${goalPanel}${form}</div>` + chart + `
    <div class="panel">
      <h2 class="panel-title">运动记录</h2><p class="panel-sub">共 ${mine.length} 条</p>
      <div class="table-wrap"><table>
        <thead><tr><th>日期</th><th>类型</th><th>时长</th><th>步数</th><th>消耗</th><th>备注</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="6" class="empty">还没有运动记录，今天动起来吧</td></tr>'}</tbody>
      </table></div>
    </div>`);
}
async function saveWorkout() {
  if (!requireStudent('保存运动记录')) return;
  const u = currentUser();
  const type = document.getElementById('workout-type').value;
  const minutes = parseFloat(document.getElementById('workout-minutes').value);
  const steps = parseFloat(document.getElementById('workout-steps').value) || 0;
  const note = document.getElementById('workout-note').value.trim();
  if (!minutes || minutes <= 0) { toast('请填写运动时长', 'error'); return; }
  const rate = { '跑步': 10, '健身': 8, '球类': 7, '骑行': 6, '步行': 3, '其他': 5 }[type] || 5;
  db.workouts.push({ id: 'w' + Date.now(), userId: u.id, date: today(), type, minutes, steps, calories: Math.round(minutes * rate), note, createdAt: new Date().toISOString() });
  if (!await saveDB(db)) return; toast('运动记录已保存', 'success'); render();
}

/* ============ 学生功能：今日课程 ============ */
function sleepHours(s) {
  if (!s) return 0;
  if (s.indexOf('8小时以上') >= 0) return 8.5;
  if (s.indexOf('7-8') >= 0) return 7.5;
  if (s.indexOf('6-7') >= 0) return 6.5;
  if (s.indexOf('少于6') >= 0) return 5.5;
  return parseFloat(s) || 0;
}
function renderCourses() {
  const day = new Date().getDay();
  const weekName = ['日','一','二','三','四','五','六'][day];
  const courses = db.courses.filter(c => c.day === day).sort((a,b) => a.time.localeCompare(b.time));
  const early = courses.find(c => c.time.startsWith('08:00'));
  const header = pageHeader('📚', '今日课程', `${today()} · 星期${weekName} · 共 ${courses.length} 节课`, `<button class="btn btn-green" onclick="focusCheckinForm()">去打卡</button>`);
  const banner = early
    ? `<div class="checkin-banner"><span class="banner-icon">⏰</span><div><strong>早八提醒：${escapeHtml(early.name)}</strong><span>${early.time} · ${escapeHtml(early.room)} · ${escapeHtml(early.teacher)}，提前到教室并完成今日打卡</span></div></div>`
    : `<div class="checkin-banner done"><span class="banner-icon">✓</span><div><strong>今天没有早八课程</strong><span>可以适当放松，但仍需完成每日健康打卡</span></div></div>`;
  const cards = courses.map(c => `
    <div class="course-card">
      <div class="course-time">${c.time}</div>
      <div class="course-main"><strong>${escapeHtml(c.name)}</strong><span>${escapeHtml(c.teacher)} · ${escapeHtml(c.room)}</span></div>
      ${c.time.startsWith('08:00') ? '<span class="badge warn">早八</span>' : ''}
    </div>`).join('');
  const week = ['一','二','三','四','五'].map((w, i) => {
    const count = db.courses.filter(c => c.day === i + 1).length;
    return `<div class="week-day ${day === i + 1 ? 'active' : ''}"><b>周${w}</b><span>${count} 节</span></div>`;
  }).join('');
  renderShell(header + banner + `
    <div class="panel">
      <h2 class="panel-title">今日课表</h2><p class="panel-sub">点击「去打卡」完成今日健康上报</p>
      <div class="course-list">${cards || '<div class="empty">今天没有课程，好好休息</div>'}</div>
    </div>
    <div class="panel">
      <h2 class="panel-title">本周课程概览</h2><p class="panel-sub">周一至周五课程数量</p>
      <div class="week-strip">${week}</div>
    </div>`);
}

/* ============ 学生功能：健康周报 ============ */
function renderWeeklyReport() {
  const u = currentUser();
  const recs = myRecords().slice(0, 7).reverse();
  const avgSleep = recs.length ? (recs.reduce((s,r) => s + sleepHours(r.sleep), 0) / recs.length).toFixed(1) : '0';
  const totalExercise = recs.reduce((s,r) => s + (r.exercise || 0), 0);
  const avgWater = recs.length ? Math.round(recs.reduce((s,r) => s + (r.water || 0), 0) / recs.length) : 0;
  const goodMood = recs.filter(r => ['很好','不错'].includes(r.mood)).length;
  const header = pageHeader('📊', '健康周报', '最近 7 次打卡的睡眠、运动与心情数据分析', `<button class="btn btn-outline" onclick="go('records')">查看记录</button>`);
  const tiles = `
    <div class="card-row">
      <div class="tile"><div class="tile-head"><span class="tile-label">平均睡眠</span><span class="tile-icon olive">🌙</span></div><div class="tile-value">${avgSleep} <small>小时</small></div><div class="tile-foot">建议 7-8 小时</div></div>
      <div class="tile"><div class="tile-head"><span class="tile-label">累计运动</span><span class="tile-icon green">🏃</span></div><div class="tile-value">${totalExercise} <small>分钟</small></div><div class="tile-foot">建议每天 30 分钟</div></div>
      <div class="tile"><div class="tile-head"><span class="tile-label">平均饮水</span><span class="tile-icon blue">💧</span></div><div class="tile-value">${avgWater} <small>杯</small></div><div class="tile-foot">建议每天 6-8 杯</div></div>
    </div>`;
  const W = 520, H = 180, P = 30;
  const trendPoints = [];
  const bars = recs.map((r, i) => {
    const hours = sleepHours(r.sleep);
    const h = hours / 10 * (H - 2 * P);
    const x = P + i * (W - 2 * P) / Math.max(recs.length, 1) + 14;
    const cx = x + 13, cy = H - P - h;
    trendPoints.push([cx, cy, hours]);
    return `<rect x="${x}" y="${cy}" width="26" height="${h}" rx="5" fill="${hours >= 7 ? '#769365' : '#749AB2'}"/>
            <text x="${cx}" y="${H - 8}" font-size="10" fill="#9a9d94" text-anchor="middle">${r.date.slice(5)}</text>`;
  }).join('');
  const trendLine = trendPoints.length > 1
    ? `<polyline points="${trendPoints.map(p => p[0] + ',' + p[1]).join(' ')}" fill="none" stroke="#5D4C68" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`
    : '';
  const trendDots = trendPoints.map(([cx, cy, hours]) => `
    <circle cx="${cx}" cy="${cy}" r="4" fill="#fff" stroke="#5D4C68" stroke-width="2"/>
    <text x="${cx}" y="${cy - 9}" font-size="10" font-weight="700" fill="#5D4C68" text-anchor="middle">${hours}h</text>`).join('');
  const legend = `<g transform="translate(${W - 128}, 12)">
    <rect x="0" y="-5" width="10" height="9" rx="2" fill="#769365"/>
    <text x="14" y="3" font-size="10" fill="#9a9d94">睡眠时长</text>
    <line x1="68" y1="-1" x2="82" y2="-1" stroke="#5D4C68" stroke-width="2"/>
    <circle cx="75" cy="-1" r="2.5" fill="#fff" stroke="#5D4C68" stroke-width="1.5"/>
    <text x="86" y="3" font-size="10" fill="#9a9d94">趋势</text>
  </g>`;
  const chart = recs.length ? `<div class="chart-wrap"><svg viewBox="0 0 ${W} ${H}">
    <line x1="${P}" y1="${H-P}" x2="${W-P}" y2="${H-P}" stroke="#e7e9e3"/>
    ${legend}
    ${bars}
    ${trendLine}
    ${trendDots}
  </svg></div>` : '<div class="empty">打卡两次后生成周报图表</div>';
  const moodPanel = `
    <div class="panel">
      <h2 class="panel-title">心情分布</h2><p class="panel-sub">最近 ${recs.length} 次打卡心情</p>
      <div class="mood-row">${['很好','不错','一般','低落','焦虑'].map(m => {
        const n = recs.filter(r => r.mood === m).length;
        return `<div class="mood-item"><b>${n}</b><span>${m}</span></div>`;
      }).join('')}</div>
      <div class="widget-note" style="color:var(--muted);">积极心情 ${goodMood} / ${recs.length} 次${goodMood < recs.length / 2 ? ' · 最近状态偏低落，注意休息和与朋友交流' : ' · 状态不错，继续保持！'}</div>
    </div>`;
  renderShell(header + tiles + `
    <div class="panel"><h2 class="panel-title">睡眠时长趋势</h2><p class="panel-sub">最近 7 次打卡的睡眠记录</p>${chart}</div>` + moodPanel);
}

/* ============ 学生功能：打卡榜单 ============ */
function renderRanking() {
  const me = currentUser();
  const myClass = me.className || '未分班';
  const students = db.users.filter(u => u.role !== 'admin' && (u.className || '未分班') === myClass).map(u => ({
    u, streak: streakDays(u.id), week: rangeRate(u.id, 7).done, total: db.records.filter(r => r.userId === u.id).length
  })).sort((a,b) => b.streak - a.streak || b.week - a.week || b.total - a.total);
  const studentsWithRecords = students.filter(s => s.total > 0);
  const ranking = studentsWithRecords.length ? studentsWithRecords : students;
  const header = pageHeader('🏆', '班级打卡榜单', `${escapeHtml(myClass)} · 同班同学连续打卡与本周打卡次数排行`);
  const medals = ['🥇','🥈','🥉'];
  const top = ranking.slice(0,3).map((s, i) => `
    <div class="gcard ${i === 0 ? 'green' : i === 1 ? 'air' : 'violet'}">
      <div class="gcard-top"><span class="gcard-icon">${medals[i]}</span><span class="gcard-arrow">${i + 1}</span></div>
      <div><div class="gcard-title">${escapeHtml(s.u.name)} · ${escapeHtml(s.u.className)}</div><div class="gcard-value">${s.streak} <small>天连续</small></div></div>
      <div class="gcard-foot"><span>本周 ${s.week}/7 天</span><span>累计 ${s.total} 次</span></div>
    </div>`).join('');
  const rows = ranking.map((s, i) => `
    <tr class="clickable-row" onclick="showUserDetail('${s.u.id}')">
      <td>${i + 1}</td><td><span class="link-name">${escapeHtml(s.u.name)}</span></td>
      <td>${escapeHtml(s.u.className)}</td><td>${escapeHtml(s.u.dormitory || '-')}</td>
      <td>${s.streak} 天</td><td>${s.week} / 7</td><td>${s.total} 次</td>
    </tr>`).join('');
  const myRank = ranking.findIndex(s => s.u.id === me.id) + 1;
  renderShell(header + `
    <div class="card-row">
      <div class="tile"><div class="tile-head"><span class="tile-label">我的班级</span><span class="tile-icon olive">▦</span></div><div class="tile-value" style="font-size:20px;">${escapeHtml(myClass)}</div><div class="tile-foot">同班同学 ${students.length} 人</div></div>
      <div class="tile"><div class="tile-head"><span class="tile-label">我的名次</span><span class="tile-icon green">🏆</span></div><div class="tile-value">${myRank || '-'} <small>/ ${ranking.length}</small></div><div class="tile-foot">按连续打卡天数排名</div></div>
      <div class="tile"><div class="tile-head"><span class="tile-label">班级已打卡</span><span class="tile-icon blue">✓</span></div><div class="tile-value">${studentsWithRecords.length} <small>/ ${students.length}</small></div><div class="tile-foot">至少有 1 条打卡记录</div></div>
    </div>
    <div class="gradient-row" style="grid-template-columns:repeat(3,1fr);">${top || '<div class="empty">同班暂无学生数据</div>'}</div>
    <div class="panel">
      <h2 class="panel-title">班级完整排行</h2><p class="panel-sub">仅显示 ${escapeHtml(myClass)} 的同学 · 按连续打卡天数排序，点击行查看档案</p>
      <div class="table-wrap"><table>
        <thead><tr><th>名次</th><th>姓名</th><th>班级</th><th>宿舍</th><th>连续打卡</th><th>本周</th><th>累计</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
    </div>`);
}

/* ============ 学生功能：请假申请 ============ */
function renderLeaves() {
  const u = currentUser();
  const mine = db.leaves.filter(l => l.userId === u.id).sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  const header = pageHeader('📝', '请假申请', '提交病假、事假或离校申请，辅导员将在线审批');
  const form = `
    <div class="panel">
      <h2 class="panel-title">提交申请</h2><p class="panel-sub">请填写真实信息，便于辅导员审批</p>
      <div class="form-grid">
        <div class="form-group"><label class="form-label">请假类型</label>
          <select class="select" id="leave-type"><option value="病假">病假</option><option value="事假">事假</option><option value="离校">离校申请</option></select>
        </div>
        <div class="form-group"><label class="form-label">学号</label><input class="input" value="${escapeHtml(u.studentId)}" disabled /></div>
        <div class="form-group"><label class="form-label">开始日期</label><input class="input" id="leave-start" type="date" value="${today()}" /></div>
        <div class="form-group"><label class="form-label">结束日期</label><input class="input" id="leave-end" type="date" value="${today()}" /></div>
        <div class="form-group full"><label class="form-label">请假原因</label><textarea class="textarea" id="leave-reason" placeholder="请说明请假原因、去向及联系方式"></textarea></div>
      </div>
      <div class="form-actions"><button class="btn btn-green" onclick="submitLeave()">提交申请</button></div>
    </div>`;
  const rows = mine.map(l => `<tr>
    <td>${l.type}</td><td>${l.start} ~ ${l.end}</td><td>${escapeHtml(l.reason)}</td>
    <td><span class="badge ${l.status === 'approved' ? 'ok' : l.status === 'rejected' ? 'bad' : 'warn'}">${l.status === 'approved' ? '已通过' : l.status === 'rejected' ? '已驳回' : '待审批'}</span></td>
    <td>${fmtDateTime(l.createdAt)}</td></tr>`).join('');
  renderShell(header + form + `
    <div class="panel">
      <h2 class="panel-title">我的申请</h2><p class="panel-sub">共 ${mine.length} 条</p>
      <div class="table-wrap"><table>
        <thead><tr><th>类型</th><th>日期</th><th>原因</th><th>状态</th><th>提交时间</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5" class="empty">暂无请假申请</td></tr>'}</tbody>
      </table></div>
    </div>`);
}
async function submitLeave() {
  if (!requireStudent('提交请假申请')) return;
  if (!currentUser() || currentUser().role === 'admin') return;
  const type = document.getElementById('leave-type').value;
  const start = document.getElementById('leave-start').value;
  const end = document.getElementById('leave-end').value;
  const reason = document.getElementById('leave-reason').value.trim();
  if (!start || !end || !reason) { toast('请填写日期和请假原因', 'error'); return; }
  if (end < start) { toast('结束日期不能早于开始日期', 'error'); return; }
  db.leaves.push({ id: 'l' + Date.now(), userId: currentUser().id, type, start, end, reason, status: 'pending', createdAt: new Date().toISOString() });
  if (!await saveDB(db)) return; toast('请假申请已提交，等待辅导员审批', 'success'); render();
}

/* ============ 辅导员功能：异常处置与联系学生 ============ */
function latestContact(studentId) {
  return (db.contacts || []).filter(c => c.studentId === studentId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] || null;
}
function contactAdvice(issues) {
  if (issues.includes('健康异常')) {
    return '立即电话联系学生，确认体温、症状和是否就医；提醒佩戴口罩、避免带病上课，必要时前往校医院并同步上报学院与家长。';
  }
  if (issues.some(i => i.includes('心情') || i.includes('睡眠'))) {
    return '尽快安排一次谈心，了解压力来源和作息情况；提醒规律作息，若情绪持续低落建议转介学校心理中心。';
  }
  if (issues.includes('今日未打卡') || issues.includes('连续中断')) {
    return '先发送提醒确认学生安全，再通过电话或宿舍走访了解未打卡原因，督促及时补报健康情况。';
  }
  return '主动联系学生了解近况，记录沟通结果并持续关注后续打卡数据。';
}
function focusStudents() {
  const students = db.users.filter(u => u.role !== 'admin');
  return students.map(u => {
    const recs = myRecordsOf(u.id);
    const latest = recs[0];
    const issues = [];
    if (!todayRecord(u.id)) issues.push('今日未打卡');
    if (streakDays(u.id) === 0 && recs.length) issues.push('连续中断');
    if (latest && latest.sleep && sleepHours(latest.sleep) < 7) issues.push('睡眠不足');
    if (latest && ['低落','焦虑'].includes(latest.mood)) issues.push('心情不佳');
    if (latest && (latest.health !== '健康' || latest.temperature > 37.3)) issues.push('健康异常');
    return { u, latest, issues };
  }).filter(x => x.issues.length).sort((a, b) => b.issues.length - a.issues.length);
}
function contactFirstAbnormal() {
  if (!requireAdmin('联系学生')) return;
  const list = focusStudents().filter(x => x.issues.includes('健康异常'));
  if (!list.length) { toast('当前没有健康异常学生', 'success'); return; }
  showContactStudent(list[0].u.id);
}
function copyStudentId(studentId) {
  const u = db.users.find(x => x.id === studentId);
  if (!u) return;
  const text = u.studentId || u.username;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => toast(`学号 ${text} 已复制`, 'success')).catch(() => toast(`学号：${text}`));
  } else {
    toast(`学号：${text}`);
  }
}
function showContactStudent(studentId) {
  if (!requireAdmin('查看学生联系信息')) return;
  const u = db.users.find(x => x.id === studentId);
  if (!u) return;
  const latest = myRecordsOf(studentId)[0];
  const issues = (focusStudents().find(x => x.u.id === studentId) || {}).issues || [];
  const advice = contactAdvice(issues);
  const phone = u.phone || '';
  const last = latestContact(studentId);
  const smsBody = encodeURIComponent(`同学你好，系统检测到你的健康打卡数据存在异常（${issues.join('、') || '请查看打卡'}），请及时联系辅导员说明情况。`);
  showModal(`联系学生 · ${escapeHtml(u.name)}`, `
    <div class="contact-profile">
      <span class="emp-avatar">${escapeHtml(u.name.charAt(0))}</span>
      <div><b>${escapeHtml(u.name)}</b><span>${escapeHtml(u.className || '-')} · ${escapeHtml(u.dormitory || '-')}</span></div>
      <span class="badge ${issues.includes('健康异常') ? 'bad' : 'warn'}">${issues.length ? '需处置' : '已关注'}</span>
    </div>
    <div class="contact-advice"><strong>建议立即采取措施</strong><p>${escapeHtml(advice)}</p></div>
    <div class="contact-info">
      <span>学号：${escapeHtml(u.studentId || u.username)}</span>
      <span>手机：${phone ? escapeHtml(phone) : '未登记'}</span>
      <span>最近打卡：${latest ? `${latest.date} · ${latest.temperature}℃ · ${escapeHtml(latest.health)}` : '暂无记录'}</span>
    </div>
    ${issues.length ? `<div class="focus-tags">${issues.map(t => `<span class="focus-tag">${escapeHtml(t)}</span>`).join('')}</div>` : ''}
    <div class="contact-actions">
      ${phone ? `<a class="btn btn-danger" href="tel:${escapeHtml(phone)}">拨打电话</a><a class="btn btn-outline" href="sms:${escapeHtml(phone)}?body=${smsBody}">发送短信</a>` : '<span class="muted">未登记手机号，请通过班级群或宿舍走访联系</span>'}
      <button class="btn btn-outline" onclick="copyStudentId('${studentId}')">复制学号</button>
    </div>
    <div class="form-group"><label class="form-label">联系方式</label>
      <select class="select" id="contact-channel">
        <option value="电话">电话</option><option value="短信">短信</option><option value="微信">微信</option><option value="宿舍走访">宿舍走访</option><option value="班级群">班级群</option>
      </select>
    </div>
    <div class="form-group"><label class="form-label">处理结果</label>
      <select class="select" id="contact-result">
        <option value="已提醒休息观察">已提醒休息观察</option><option value="建议就医">建议就医</option><option value="已联系家长">已联系家长</option><option value="已上报学院">已上报学院</option><option value="已转介心理中心">已转介心理中心</option>
      </select>
    </div>
    <div class="form-group"><label class="form-label">沟通内容</label>
      <textarea class="input" id="contact-note" rows="3" placeholder="记录学生反馈与后续安排"></textarea>
    </div>
    ${last ? `<div class="contact-history">上次联系：${fmtDateTime(last.createdAt)} · ${escapeHtml(last.result)}</div>` : ''}
    <div class="form-actions"><button class="btn btn-green" onclick="submitContact('${studentId}')">记录联系</button><button class="btn btn-outline" onclick="closeModal()">取消</button></div>`);
}
async function submitContact(studentId) {
  if (!requireAdmin('记录学生联系情况')) return;
  const channel = document.getElementById('contact-channel').value;
  const result = document.getElementById('contact-result').value;
  const note = document.getElementById('contact-note').value.trim();
  db.contacts.push({ id: 'ct' + Date.now(), studentId, channel, result, note, createdAt: new Date().toISOString() });
  if (!await saveDB(db)) return; closeModal(); toast('已记录联系情况，将持续关注该同学', 'success'); render();
}

/* ============ 辅导员功能：重点关注 ============ */
function renderFocus() {
  const students = db.users.filter(u => u.role !== 'admin');
  const list = focusStudents();
  const healthList = list.filter(x => x.issues.includes('健康异常'));
  const headerExtra = healthList.length ? `<button class="btn btn-danger" onclick="contactFirstAbnormal()">立即联系异常学生</button>` : '';
  const header = pageHeader('🎯', '重点关注', `${list.length} 位同学需要关注，数据来自每日健康打卡`, headerExtra);
  const urgentPanel = healthList.length ? `
    <div class="panel urgent-panel">
      <h2 class="panel-title">需立即处置 <span class="badge bad">${healthList.length}</span></h2>
      <p class="panel-sub">发现学生发热或健康异常，请尽快联系确认并采取相应措施</p>
      <div class="urgent-list">
        ${healthList.map(x => `<div class="urgent-item">
          <div><b>${escapeHtml(x.u.name)}</b><span>${escapeHtml(x.u.className)} · ${x.latest ? `${x.latest.temperature}℃ · ${escapeHtml(x.latest.health)}` : '暂无记录'}</span></div>
          <button class="btn btn-danger" onclick="showContactStudent('${x.u.id}')">立即联系</button>
        </div>`).join('')}
      </div>
    </div>` : '';
  const cards = list.map(item => {
    const ct = latestContact(item.u.id);
    return `
    <div class="focus-card">
      <div class="focus-head">
        <span class="emp-avatar">${escapeHtml(item.u.name.charAt(0))}</span>
        <div class="focus-name"><strong>${escapeHtml(item.u.name)}</strong><span>${escapeHtml(item.u.className)} · ${escapeHtml(item.u.dormitory)}</span></div>
        <span class="badge ${item.issues.length >= 3 ? 'bad' : 'warn'}">${item.issues.length} 项关注</span>
      </div>
      <div class="focus-tags">${item.issues.map(t => `<span class="focus-tag">${t}</span>`).join('')}${ct ? '<span class="focus-tag done">已联系</span>' : ''}</div>
      <div class="focus-meta">最近打卡：${item.latest ? `${item.latest.date} · ${item.latest.temperature}℃ · ${escapeHtml(item.latest.mood || '未填写')}` : '暂无记录'}${ct ? ` · 上次联系 ${fmtDateTime(ct.createdAt)}` : ''}</div>
      <div class="leave-actions">
        <button class="btn ${item.issues.includes('健康异常') ? 'btn-danger' : 'btn-green'}" onclick="showContactStudent('${item.u.id}')">联系学生</button>
        <button class="btn btn-outline" onclick="showUserDetail('${item.u.id}')">查看档案</button>
        <button class="btn btn-outline" onclick="go('notice')">发布提醒</button>
      </div>
    </div>`;
  }).join('');
  const normal = students.length - list.length;
  renderShell(header + urgentPanel + `
    <div class="card-row">
      <div class="tile"><div class="tile-head"><span class="tile-label">需关注</span><span class="tile-icon olive">🎯</span></div><div class="tile-value">${list.length} <small>人</small></div></div>
      <div class="tile"><div class="tile-head"><span class="tile-label">健康异常</span><span class="tile-icon red">!</span></div><div class="tile-value" style="color:var(--danger)">${healthList.length} <small>人</small></div></div>
      <div class="tile"><div class="tile-head"><span class="tile-label">状态正常</span><span class="tile-icon green">✓</span></div><div class="tile-value">${normal} <small>人</small></div></div>
    </div>
    <div class="panel">
      <h2 class="panel-title">关注列表</h2><p class="panel-sub">按问题数量排序，发现异常请立即联系学生并记录处置情况</p>
      <div class="leave-list">${cards || '<div class="empty">全员状态良好，暂无需要关注的同学</div>'}</div>
    </div>`);
}

/* ============ 辅导员功能：请假审批 ============ */
async function reviewLeave(id, status) {
  if (currentUser()?.role !== 'admin' || !['approved', 'rejected'].includes(status)) return;
  const l = db.leaves.find(x => x.id === id);
  if (!l) return;
  l.status = status;
  l.reviewedAt = new Date().toISOString();
  if (!await saveDB(db)) return;
  toast(status === 'approved' ? '已通过请假申请' : '已驳回请假申请', status === 'approved' ? 'success' : 'error');
  render();
}
function renderLeaveReview() {
  const pending = db.leaves.filter(l => l.status === 'pending').sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  const all = [...db.leaves].sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  const header = pageHeader('✅', '请假审批', `${pending.length} 条待审批申请，审批结果学生端实时可见`);
  const cards = pending.map(l => {
    const u = db.users.find(x => x.id === l.userId);
    return `<div class="leave-card">
      <div class="leave-head"><strong>${escapeHtml(u ? u.name : '-')}</strong><span class="badge warn">待审批</span></div>
      <div class="leave-meta">${escapeHtml(u ? u.className : '-')} · ${escapeHtml(u ? u.dormitory : '-')} · ${escapeHtml(u ? u.studentId : '-')}</div>
      <div class="leave-body"><b>${l.type}</b> · ${l.start} ~ ${l.end}<p>${escapeHtml(l.reason)}</p></div>
      <div class="leave-actions">
        <button class="btn btn-green" onclick="reviewLeave('${l.id}','approved')">通过</button>
        <button class="btn btn-outline" onclick="reviewLeave('${l.id}','rejected')">驳回</button>
      </div>
    </div>`;
  }).join('');
  const rows = all.map(l => {
    const u = db.users.find(x => x.id === l.userId);
    return `<tr><td>${escapeHtml(u ? u.name : '-')}</td><td>${l.type}</td><td>${l.start} ~ ${l.end}</td>
      <td>${escapeHtml(l.reason)}</td>
      <td><span class="badge ${l.status === 'approved' ? 'ok' : l.status === 'rejected' ? 'bad' : 'warn'}">${l.status === 'approved' ? '已通过' : l.status === 'rejected' ? '已驳回' : '待审批'}</span></td></tr>`;
  }).join('');
  renderShell(header + `
    <div class="panel">
      <h2 class="panel-title">待审批申请 <span class="badge warn">${pending.length}</span></h2>
      <p class="panel-sub">请结合学生健康打卡记录进行审批</p>
      <div class="leave-list">${cards || '<div class="empty">暂无待审批申请</div>'}</div>
    </div>
    <div class="panel">
      <h2 class="panel-title">全部申请</h2><p class="panel-sub">共 ${all.length} 条</p>
      <div class="table-wrap"><table>
        <thead><tr><th>学生</th><th>类型</th><th>日期</th><th>原因</th><th>状态</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5" class="empty">暂无申请记录</td></tr>'}</tbody>
      </table></div>
    </div>`);
}

/* ============ 辅导员功能：班级 / 宿舍统计 ============ */
function renderClasses() {
  const students = db.users.filter(x => x.role !== 'admin');
  const classMap = {}, dormMap = {};
  students.forEach(u => {
    const c = u.className || '未分班';
    const d = u.dormitory || '未分配';
    (classMap[c] = classMap[c] || []).push(u);
    (dormMap[d] = dormMap[d] || []).push(u);
  });
  const stat = group => {
    const checked = group.filter(u => todayRecord(u.id)).length;
    const sleeps = group.map(u => { const r = todayRecord(u.id) || myRecordsOf(u.id)[0]; return r ? sleepHours(r.sleep) : 0; }).filter(x => x > 0);
    const avg = sleeps.length ? (sleeps.reduce((a,b) => a + b, 0) / sleeps.length).toFixed(1) : '--';
    const abnormal = group.filter(u => { const r = todayRecord(u.id); return r && (r.health !== '健康' || r.temperature > 37.3); }).length;
    return { count: group.length, checked, pct: group.length ? Math.round(checked / group.length * 100) : 0, avg, abnormal };
  };
  const classCards = Object.entries(classMap).map(([name, group]) => {
    const s = stat(group);
    return `<div class="gcard green">
      <div class="gcard-top"><span class="gcard-icon">▦</span><span class="gcard-arrow">↗</span></div>
      <div><div class="gcard-title">${escapeHtml(name)}</div><div class="gcard-value">${s.pct}<small>% 今日打卡率</small></div></div>
      <div class="gcard-foot"><span>${s.checked}/${s.count} 人已打卡</span><span>平均睡眠 ${s.avg}h</span><span>异常 ${s.abnormal} 人</span></div>
    </div>`;
  }).join('');
  const dormRows = Object.entries(dormMap).map(([name, group]) => {
    const s = stat(group);
    return `<tr class="clickable-row" onclick="showModal('${escapeHtml(name)}', '<p>宿舍成员：${escapeHtml(group.map(u=>u.name).join('、'))}</p>')">
      <td>${escapeHtml(name)}</td><td>${s.count} 人</td><td>${s.checked} / ${s.count}</td><td>${s.pct}%</td><td>${s.avg} 小时</td><td>${s.abnormal} 人</td>
    </tr>`;
  }).join('');
  const header = pageHeader('🏫', '班级与宿舍', '按班级、宿舍维度统计打卡率、睡眠与异常情况');
  renderShell(header + `
    <div class="gradient-row">${classCards}</div>
    <div class="panel">
      <h2 class="panel-title">宿舍概览</h2><p class="panel-sub">点击行查看宿舍成员</p>
      <div class="table-wrap"><table>
        <thead><tr><th>宿舍</th><th>人数</th><th>今日打卡</th><th>打卡率</th><th>平均睡眠</th><th>异常</th></tr></thead>
        <tbody>${dormRows}</tbody>
      </table></div>
    </div>`);
}
function myRecordsOf(userId) { return db.records.filter(r => r.userId === userId).sort((a,b) => b.date.localeCompare(a.date)); }

/* ============ 统一页面页头：突出当前页面重点 ============ */
function pageHeader(icon, title, subtitle, extra = '') {
  return `
    <div class="page-header">
      <div class="page-header-icon">${icon}</div>
      <div class="page-header-text"><h1>${title}</h1><p>${subtitle}</p></div>
      ${extra ? `<div class="page-header-extra">${extra}</div>` : ''}
    </div>`;
}

/* ============ 月历热力图 ============ */
function renderCalendarHtml(userId) {
  const d = new Date();
  const y = d.getFullYear(), m = d.getMonth();
  const firstDay = new Date(y, m, 1).getDay();
  const total = new Date(y, m + 1, 0).getDate();
  const map = new Map(db.records.filter(r => r.userId === userId).map(r => [r.date, r]));
  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push('<div class="cal-cell blank"></div>');
  for (let day = 1; day <= total; day++) {
    const date = dateStr(new Date(y, m, day));
    const r = map.get(date);
    const cls = r ? (r.health === '健康' ? 'done' : 'abnormal') : '';
    const todayCls = day === d.getDate() ? ' today' : '';
    cells.push(`<button class="cal-cell ${cls}${todayCls}" onclick="showDateDetail('${date}')" title="${date}${r ? ' · ' + r.temperature + '℃ · ' + escapeHtml(r.health) : ' · 未打卡'}">${day}</button>`);
  }
  return `
    <div class="calendar">
      <div class="calendar-head">${['日','一','二','三','四','五','六'].map(w => `<span>${w}</span>`).join('')}</div>
      <div class="calendar-grid">${cells.join('')}</div>
      <div class="calendar-legend">
        <span><i class="legend-dot" style="background:var(--asparagus)"></i>已打卡</span>
        <span><i class="legend-dot" style="background:var(--danger)"></i>异常</span>
        <span><i class="legend-dot" style="background:#eef0ec"></i>未打卡</span>
      </div>
    </div>`;
}

/* ============ 独立打卡板块页（核心功能页） ============ */
function renderCheckinForm() {
  const u = currentUser();
  const rec = todayRecord(u.id);
  const records = myRecords();
  const header = pageHeader('✚', '每日健康打卡', '体温 · 睡眠 · 运动 · 心情，记录你的校园健康状态', `<span class="date-pill">◷ ${today()}</span>`);
  const banner = rec
    ? `<div class="checkin-banner done"><span class="banner-icon">✓</span><div><strong>今日已完成打卡</strong><span>${rec.temperature} ℃ · ${escapeHtml(rec.health)} · ${fmtDateTime(rec.createdAt)}</span></div><button class="btn btn-outline" onclick="showRecordDetail('${rec.id}')">查看详情</button></div>`
    : `<div class="checkin-banner"><span class="banner-icon">◷</span><div><strong>今日待打卡</strong><span>请填写下方信息完成今日健康上报，每天仅限一次</span></div></div>`;
  const formArea = rec
    ? `<div class="info-grid" style="margin-top:0;">
        <div class="info-item"><div class="info-label">体温</div><div class="info-value">${rec.temperature} ℃</div></div>
        <div class="info-item"><div class="info-label">健康状况</div><div class="info-value">${escapeHtml(rec.health)}</div></div>
        <div class="info-item"><div class="info-label">昨晚睡眠</div><div class="info-value">${escapeHtml(rec.sleep || '未填写')}</div></div>
        <div class="info-item"><div class="info-label">今日运动</div><div class="info-value">${rec.exercise ? rec.exercise + ' 分钟' : '未填写'}</div></div>
        <div class="info-item"><div class="info-label">今日饮水</div><div class="info-value">${rec.water ? rec.water + ' 杯' : '未填写'}</div></div>
        <div class="info-item"><div class="info-label">心情状态</div><div class="info-value">${escapeHtml(rec.mood || '未填写')}</div></div>
        <div class="info-item" style="grid-column:1/-1;"><div class="info-label">症状上报</div><div class="info-value">${escapeHtml((rec.symptoms && rec.symptoms.length ? rec.symptoms.join('、') : '无症状'))}</div></div>
        <div class="info-item" style="grid-column:1/-1;"><div class="info-label">备注</div><div class="info-value">${escapeHtml(rec.remark || '无')}</div></div>
        <div class="info-item" style="grid-column:1/-1;"><div class="info-label">提交时间</div><div class="info-value">${fmtDateTime(rec.createdAt)}</div></div>
      </div>`
    : `<div id="health-punch-host"></div>`;
  const main = `
    <div class="panel checkin-panel">
      <h2 class="panel-title">${rec ? '今日打卡详情' : '填写健康信息'}</h2>
      <p class="panel-sub">${rec ? '当天已打卡，信息已锁定' : '带 * 为必填项，请如实填写'}</p>
      ${formArea}
    </div>`;
  const pet = getMyPet();
  const petInfo = petLevelInfo(records.length);
  const petMini = `
    <div class="panel pet-mini clickable" onclick="go('pets')" title="进入萌宠小屋">
      <h2 class="panel-title">我的萌宠 <span style="float:right;font-weight:400;color:var(--muted);font-size:12px;">进入 →</span></h2>
      <div class="pet-mini-body">
        ${pet ? petStageHtml(pet, 'small') : '<div class="pet-mini-empty">🐾</div>'}
        <div class="pet-mini-info">
          <b>${pet ? escapeHtml(pet.name) : '还没有伙伴'}</b>
          <span>${pet ? `Lv.${petInfo.level} · ${petInfo.title}` : '选择萌宠，陪你打卡'}</span>
        </div>
      </div>
    </div>`;
  const side = `${petMini}
    <div class="panel">
      <h2 class="panel-title">本月打卡日历</h2><p class="panel-sub">点击日期查看当天记录</p>
      ${renderCalendarHtml(u.id)}
    </div>
    <div class="panel">
      <h2 class="panel-title">最近三次打卡</h2><p class="panel-sub">快速回顾健康状态</p>
      <div class="table-wrap"><table><thead><tr><th>日期</th><th>体温</th><th>状态</th></tr></thead><tbody>
      ${records.slice(0,3).map(r => `<tr class="clickable-row" onclick="showRecordDetail('${r.id}')"><td>${r.date.slice(5)}</td><td>${r.temperature} ℃</td><td><span class="badge ${r.health === '健康' ? 'ok' : 'bad'}">${escapeHtml(r.health)}</span></td></tr>`).join('') || '<tr><td colspan="3" class="empty">暂无记录</td></tr>'}
      </tbody></table></div>
    </div>`;
  renderShell(header + `<div class="checkin-layout"><div class="checkin-main">${banner}${main}</div><div class="checkin-side">${side}</div></div>`);
  if (!rec) mountIsland('health-punch-host', HealthPunchForm, { mobile: isMobileLayout(), preview: !mobileMedia.matches, onSubmit: submitComponentPunch });
}

/* ============ 学生管理（辅导员） ============ */
function renderEmployees() {
  const users = db.users.filter(u => u.role !== 'admin');
  const header = pageHeader('▦', '学生管理', '维护学生账号、班级与打卡档案', `<button class="btn btn-green" onclick="showEmployeeForm()">+ 新增学生</button>`);
  const cards = users.map(u => {
    const recs = db.records.filter(r => r.userId === u.id).length;
    return `<div class="employee-card">
      <div class="emp-avatar">${escapeHtml(u.name.charAt(0))}</div>
      <div class="emp-info"><strong>${escapeHtml(u.name)}</strong><span>${escapeHtml(u.className)} · ${escapeHtml(u.username)}</span></div>
      <div class="emp-stats"><div><b>${recs}</b><span>累计打卡</span></div><div><b>${streakDays(u.id)}</b><span>连续天数</span></div></div>
      <div class="emp-actions">
        <button class="btn btn-link" onclick="showUserDetail('${u.id}')">档案</button>
        <button class="btn btn-link" onclick="showEmployeeForm('${u.id}')">编辑</button>
        <button class="btn btn-link danger" onclick="deleteEmployee('${u.id}')">删除</button>
      </div>
    </div>`;
  }).join('');
  renderShell(header + `
    <div class="panel">
      <h2 class="panel-title">学生列表 <span style="font-weight:400;color:var(--muted);font-size:12px;">共 ${users.length} 人</span></h2>
      <p class="panel-sub">点击档案查看打卡详情，或编辑 / 删除学生</p>
      <div class="employee-list">${cards || '<div class="empty">暂无学生，点击右上角新增</div>'}</div>
    </div>`);
}
function showEmployeeForm(id) {
  if (!requireAdmin('管理学生')) return;
  const u = id ? db.users.find(x => x.id === id) : null;
  showModal(u ? '编辑学生' : '新增学生', `
    <div class="form-grid">
      <div class="form-group"><label class="form-label">姓名 <span class="req">*</span></label><input class="input" id="emp-name" value="${escapeHtml(u ? u.name : '')}" placeholder="学生姓名" /></div>
      <div class="form-group"><label class="form-label">专业 <span class="req">*</span></label><input class="input" id="emp-dept" value="${escapeHtml(u ? u.className : '')}" placeholder="例如 计算机科学与技术" /></div>
      <div class="form-group"><label class="form-label">账号 <span class="req">*</span></label><input class="input" id="emp-username" value="${escapeHtml(u ? u.username : '')}" placeholder="如 20230001" /><div class="field-hint info">8 位数字，须以 2023 或 2024 开头</div></div>
      <div class="form-group"><label class="form-label">密码</label><input class="input" id="emp-password" type="password" placeholder="${u ? '留空则不修改' : (flaskMode ? '请输入至少8位密码' : '默认 123456')}" /></div>
      <div class="form-group full"><label class="form-label">手机号 <span class="req">*</span></label><input class="input" id="emp-phone" value="${escapeHtml(u ? u.phone : '')}" placeholder="以 1 开头的 11 位手机号" /></div>
    </div>
    <div class="form-actions"><button class="btn btn-green" onclick="saveEmployee('${id || ''}')">保存</button><button class="btn btn-outline" onclick="closeModal()">取消</button></div>`);
}
async function saveEmployee(id) {
  if (!requireAdmin('保存学生资料')) return;
  const name = document.getElementById('emp-name').value.trim();
  const dept = document.getElementById('emp-dept').value.trim();
  const username = document.getElementById('emp-username').value.trim();
  const password = document.getElementById('emp-password').value.trim();
  const phone = document.getElementById('emp-phone').value.trim();
  if (!name || !dept || !username || !phone) { toast('请填写姓名、专业、账号和手机号', 'error'); return; }
  if (!validStudentNo(username)) { toast('账号需为 8 位数字，且以 2023 或 2024 开头', 'error'); return; }
  if (!validPhone(phone)) { toast('手机号需为以 1 开头的 11 位数字', 'error'); return; }
  if (db.users.some(x => x.username === username && x.id !== id)) { toast('该账号已存在', 'error'); return; }
  if (flaskMode && ((!id && password.length < 8) || (id && password))) { toast(id ? '真实后端暂不支持在此修改密码' : '初始密码至少8位','error'); return; }
  const cleanPhone = normalizePhone(phone);
  if (id) {
    const u = db.users.find(x => x.id === id);
    if (u) Object.assign(u, { name, className: dept, username, phone: cleanPhone, studentId: username, ...(password ? { password } : {}) });
  } else {
    db.users.push({ id: 'u' + Date.now(), name, className: dept, username, studentId: username, phone: cleanPhone, password: password || '123456', role: 'user' });
  }
  if (!await saveDB(db)) return; closeModal(); toast(id ? '学生信息已更新' : '学生已添加', 'success'); render();
}
function deleteEmployee(id) {
  if (!requireAdmin('删除学生')) return;
  const u = db.users.find(x => x.id === id);
  if (!u) return;
  showModal('删除学生', `
    <p style="font-size:14px;">确定删除学生「${escapeHtml(u.name)}」吗？${flaskMode ? '真实数据库中的关联记录也会删除。' : '其历史打卡记录会保留在导出数据中。'}</p>
    <div class="form-actions"><button class="btn btn-danger" onclick="confirmDeleteEmployee('${id}')">确认删除</button><button class="btn btn-outline" onclick="closeModal()">取消</button></div>`);
}
async function confirmDeleteEmployee(id) {
  if (!requireAdmin('删除学生')) return;
  const target = db.users.find(x => String(x.id) === String(id));
  if (!target || !canManageStudent(target, currentUser())) { toast('不能删除该账号', 'error'); return; }
  db.users = db.users.filter(x => x.id !== id);
  if (!await saveDB(db)) return; closeModal(); toast('学生已删除', 'success'); render();
}

/* ============ 学生密码重置申请 ============ */
let lastResetPopupKey = '';
function pendingResetRequests() {
  return (db.resetRequests || []).filter(r => r.status === 'pending');
}
function maybeShowResetRequestPopup() {
  const u = currentUser();
  if (!u || u.role !== 'admin') return;
  const pending = pendingResetRequests();
  const key = pending.map(r => r.id).join(',');
  if (!pending.length) { lastResetPopupKey = ''; return; }
  if (key === lastResetPopupKey) return;
  lastResetPopupKey = key;
  showResetRequestPopup();
}
function snoozeResetPopup() {
  lastResetPopupKey = pendingResetRequests().map(r => r.id).join(',');
  closeModal();
}
function showResetRequestPopup() {
  const pending = pendingResetRequests();
  if (!pending.length) return;
  showModal(`密码重置申请 · ${pending.length} 条待处理`, `
    <div class="reset-request-notice">${flaskMode ? '手机号匹配不代表身份已验证，请线下核实后处理申请。' : '学生已通过学号和手机号验证身份，请核对信息后处理申请。'}</div>
    <div class="reset-request-list">
      ${pending.map(r => `
        <div class="reset-request-item">
          <div class="reset-request-head">
            <b>${escapeHtml(r.name || '-')}</b>
            <span>${escapeHtml(r.sno || '-')} · ${escapeHtml(r.className || '未填写班级')}</span>
            <span class="badge warn">待处理</span>
          </div>
          <div class="reset-request-meta">申请时间：${fmtDateTime(r.createdAt)}　手机号：${escapeHtml(r.phone || '未填写')} ${r.phone ? (r.phoneMatched ? '<span class="badge ok">已匹配</span>' : '<span class="badge warn">未匹配，请核实</span>') : ''}</div>
          ${r.reason ? `<div class="reset-request-reason">申请说明：${escapeHtml(r.reason)}</div>` : ''}
          <div class="leave-actions">
            <button class="btn btn-green" onclick="approveResetRequest('${r.id}')">同意并生成临时密码</button>
            <button class="btn btn-outline" onclick="rejectResetRequest('${r.id}')">拒绝</button>
          </div>
        </div>`).join('')}
    </div>
    <div class="form-actions"><button class="btn btn-outline" onclick="snoozeResetPopup()">稍后处理</button></div>`);
}
function generateTempPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}
async function approveResetRequest(id) {
  if (!requireAdmin('处理密码重置申请')) return;
  if (flaskMode) {
    if (!confirm('请确认已线下核实学生身份，再重置密码。')) return;
    try { const result=await request.post('/auth/reset-review/'+encodeURIComponent(id),{decision:'approved',verified:true}); await refreshCore(); lastResetPopupKey=''; showModal('重置成功', `<p>请私下转交以下密码，仅显示一次：</p><div class="temp-password">${escapeHtml(result.temporaryPassword)}</div><p>提醒学生登录后立即修改密码。</p>`); } catch(err){toast(err.message,'error');} return;
  } 
  const req = (db.resetRequests || []).find(r => r.id === id);
  if (!req || req.status !== 'pending') return;
  const user = db.users.find(x => x.id === req.studentId);
  const temp = generateTempPassword();
  if (user) { user.password = temp; user.mustChangePassword = true; }
  req.status = 'approved';
  req.handledAt = new Date().toISOString();
  req.tempPassword = temp;
  if (!await saveDB(db)) return;
  lastResetPopupKey = '';
  showModal('已生成临时密码', `
    <div class="reset-result">
      <p>已为 <b>${escapeHtml(req.name || '-')}</b>（${escapeHtml(req.sno || '-')}）重置密码，请将临时密码转告学生：</p>
      <div class="temp-password">${temp}</div>
      <button class="btn btn-outline" onclick="copyTempPassword('${temp}')">复制临时密码</button>
    </div>
    <div class="form-actions"><button class="btn btn-primary" onclick="closeModal();render();">完成</button></div>`);
  toast('重置申请已同意', 'success');
}
async function rejectResetRequest(id) {
  if (!requireAdmin('处理密码重置申请')) return;
  if (flaskMode) { try{await request.post('/auth/reset-review/'+encodeURIComponent(id),{decision:'rejected'});await refreshCore();lastResetPopupKey='';closeModal();render();}catch(err){toast(err.message,'error');}return; } 
  const req = (db.resetRequests || []).find(r => r.id === id);
  if (!req || req.status !== 'pending') return;
  req.status = 'rejected';
  req.handledAt = new Date().toISOString();
  if (!await saveDB(db)) return;
  lastResetPopupKey = '';
  closeModal(); toast('已拒绝该重置申请', 'success'); render();
}
function copyTempPassword(pw) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(pw).then(() => toast('临时密码已复制', 'success')).catch(() => toast(`临时密码：${pw}`));
  } else {
    toast(`临时密码：${pw}`);
  }
}

/* ============ 临时密码强制修改 ============ */
function checkChangeField(id) {
  const el = document.getElementById(id);
  if (!el) return;
  if (id === 'changeNewPassword') {
    const r = passwordStrength(el.value);
    setFieldHint(id, r.text, r.type);
    return;
  }
  if (id === 'changeNewPassword2') {
    const p = document.getElementById('changeNewPassword');
    if (!el.value) return setFieldHint(id, '请再次输入新密码', 'info');
    if (p && el.value !== p.value) return setFieldHint(id, '两次输入的密码不一致', 'error');
    return setFieldHint(id, '两次密码一致', 'ok');
  }
}
function renderChangePassword() {
  const u = currentUser();
  pageHtml.value = `
    <div class="login-page">
      <div class="login-card">
        <div class="login-logo">
          <div class="brand-mark green">✚</div>
          <h1>设置新密码</h1>
          <p>${escapeHtml(u ? u.name : '同学')}，请先设置自己的密码</p>
        </div>
        <div class="forgot-notice">你正在使用辅导员生成的临时密码登录。为保障账号安全，请先设置新密码，之后即可正常使用所有功能。</div>
        <form id="change-password-form" novalidate>
          <input type="text" name="username" autocomplete="username" value="${escapeHtml(u ? (u.studentId || u.username) : '')}" style="display:none" />
          <div class="form-group">
            <label class="form-label" for="changeNewPassword">新密码</label>
            <input class="input" id="changeNewPassword" type="password" placeholder="${flaskMode ? '至少8位，含字母和数字' : '至少 6 位，含字母和数字'}" autocomplete="new-password" />
            <div class="field-error" id="err-changeNewPassword"></div>
            <div class="field-hint info" id="hint-changeNewPassword">${flaskMode ? "密码需至少8位，且包含字母和数字" : "密码需至少 6 位，且包含字母和数字"}</div>
          </div>
          <div class="form-group">
            <label class="form-label" for="changeNewPassword2">确认新密码</label>
            <input class="input" id="changeNewPassword2" type="password" placeholder="再次输入新密码" autocomplete="new-password" />
            <div class="field-error" id="err-changeNewPassword2"></div>
            <div class="field-hint info" id="hint-changeNewPassword2">请再次输入新密码</div>
          </div>
          <div id="change-password-error" class="login-error"></div>
          <button type="submit" class="btn btn-primary" style="width:100%;padding:12px;">设置新密码并进入</button>
        </form>
        <div class="login-tip">设置完成后将自动进入健康打卡首页。<button type="button" class="link-btn" onclick="logout()">退出登录</button></div>
      </div>
    </div>`;
  nextTick(() => {
    if (!document.getElementById('change-password-form')) return;
    document.getElementById('change-password-form').addEventListener('submit', async e => {
      e.preventDefault();
      const password = document.getElementById('changeNewPassword').value;
      const password2 = document.getElementById('changeNewPassword2').value;
      clearFieldError('changeNewPassword');
      clearFieldError('changeNewPassword2');
      const check = passwordStrength(password);
      if (!check.ok) { setFieldError('changeNewPassword', check.text); checkChangeField('changeNewPassword'); return; }
      if (password !== password2) { setFieldError('changeNewPassword2', '两次密码不一致'); checkChangeField('changeNewPassword2'); return; }
      const current = currentUser();
      if (!current) return;
      current.password = password;
      delete current.mustChangePassword;
      if (!await saveDB(db)) return;
      toast('密码设置成功，欢迎使用校园健康打卡', 'success');
      state.page = 'checkin';
      render();
    });
    ['changeNewPassword', 'changeNewPassword2'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', () => { clearFieldError(id); checkChangeField(id); });
    });
  });
}

/* ============ 路由守卫 + 总渲染 ============ */
function render() {
  clearIsland();
  if (routingReady && router.currentRoute.value.path !== routePath()) {
    router.replace(routePath()).catch(e => { console.error(e); toast('页面切换失败，请重试', 'error'); });
    return;
  }
  closeMenu();
  const u = currentUser();
  if (!u) { renderLogin(); return; }
  if (u.role !== 'admin' && u.mustChangePassword) { renderChangePassword(); return; }
  const adminPages = ['summary', 'focus', 'classes', 'employees', 'notice', 'export', 'leaveReview'];
  const userPages = ['checkin', 'checkinForm', 'alerts', 'workouts', 'weekly', 'ranking', 'records', 'meals', 'courses', 'leaves'];
  if (u.role === 'admin' && userPages.includes(state.page)) state.page = 'summary';
  if (u.role !== 'admin' && adminPages.includes(state.page)) state.page = 'checkin';
  if (state.page === 'search') { renderSearch(); return; }
  if (u.role === 'admin') {
    if (state.page === 'leaveReview') renderLeaveReview();
    else if (state.page === 'focus') renderFocus();
    else if (state.page === 'classes') renderClasses();
    else if (state.page === 'employees') renderEmployees();
    else if (state.page === 'notice') renderNotice();
    else if (state.page === 'export') renderExport();
    else if (state.page === 'pets') renderPets();
    else if (state.page === 'knowledge') renderKnowledge();
    else if (state.page === 'profile') renderProfile();
    else renderSummary();
  } else {
    if (state.page === 'meals') renderMeals();
    else if (state.page === 'courses') renderCourses();
    else if (state.page === 'leaves') renderLeaves();
    else if (state.page === 'checkinForm') renderCheckinForm();
    else if (state.page === 'pets') renderPets();
    else if (state.page === 'alerts') renderAlerts();
    else if (state.page === 'knowledge') renderKnowledge();
    else if (state.page === 'workouts') renderWorkouts();
    else if (state.page === 'weekly') renderWeeklyReport();
    else if (state.page === 'ranking') renderRanking();
    else if (state.page === 'records') renderRecords();
    else if (state.page === 'profile') renderProfile();
    else renderCheckin();
  }
  maybeShowResetRequestPopup();
}

/* ============ Vue 3 应用挂载（加载 App.vue 单文件组件） ============ */
async function boot() {
  if (flaskMode) {
    try {
      await refreshCore();
      if (getAccessToken()) {
        const { user } = await request.get('/auth/me');
        setSession({ userId: user.id, loginAt: new Date().toISOString() });
        state.setSession(getSession());
      } else { clearSession(); state.setSession(null); }
    } catch (err) {
      setAccessToken(null); clearSession(); state.setSession(null); applyCore(emptyCore());
      console.warn('真实后端会话恢复失败:', err.message);
    }
  } else await refreshCore();
  const app = createApp({ template: '<router-view />' });
  app.provide('legacyContext', { pageHtml, toasts, nearTips, recordDialog, dismissToast, closeRecordDetail, openAllRecords, aiOpen, aiInput, aiMessages, aiWidgetStyle, aiWidgetClass, toggleAIPanel, closeAIPanel, sendAIQuestion, askQuick, startAIDrag, moveAIDrag, endAIDrag });
  if (window.innerWidth <= 1280) document.body.classList.add('widget-hidden');
  app.use(pinia).use(router);
  await router.isReady();
  applyRoute(router.currentRoute.value);
  app.mount('#app');
  routingReady = true;
  mobileMedia.addEventListener('change', onViewportChange);
  render();
  if (router.currentRoute.value.meta.detail) populateRecordDialog(router.currentRoute.value.params.id);
  dateTimer = setInterval(() => { recordDate.value = today(); }, 30000);
  if (import.meta.hot) import.meta.hot.dispose(() => { clearInterval(dateTimer); mobileMedia.removeEventListener('change', onViewportChange); clearIsland(); app.unmount(); });
}

// Vite ES modules: expose only the legacy HTML event handlers used by v-html.
Object.assign(window, {
  openOwnPassword, submitOwnPassword, approveResetRequest, clearSearchHistory, closeMenu, closeModal, confirmDeleteEmployee,
  contactFirstAbnormal, editOwnProfile, saveOwnProfile, copyStudentId, copyTempPassword, deleteEmployee, doKnowledgeSearch,
  doSearch, doSearchFromPage, endAIDrag, endPetDrag, exportCSV,
  exportHTML, feedPetClick, focusCheckinForm, go, goHome,
  interactPet, logout, moveAIDrag, movePetDrag, openArticleFromSearch,
  petFloatTap, printTable, rejectResetRequest, renamePet, render,
  renderSearchSuggest, resetRecordFilter, reviewLeave, saveEmployee, saveMeal,
  saveNotice, removePinnedNotice, saveWorkout, selectPetType, setDeptFilter, setKnowledgeCat,
  setPetTab, setRecordFilter, setSearchTab, showArticle, showAuth,
  showContactStudent, showDateDetail, showEmployeeForm, showModal, showNoticeDetail,
  showPetNameForm, showRecordDetail, showUserDetail, snoozeResetPopup, startAIDrag,
  startPetDrag, submitContact, submitLeave, switchDashTab, switchMetric,
  switchProfileTab, toggleBookmark, toggleMenu, toggleMetricMenu, toggleOutfit,
  toggleSearchSuggest, toggleWidget, useSearchSuggest, switchLayout,
});

boot().catch(e => { console.error(e); const root=document.getElementById('app'); root.textContent=flaskMode ? '真实后端初始化失败，请检查 Flask（5000端口）并刷新重试。' : '数据服务启动失败，请确认 json-server 已启动（3001端口），然后刷新重试。'; const retry=document.createElement('button'); retry.textContent='重新加载'; retry.onclick=()=>location.reload(); root.append(retry); });
