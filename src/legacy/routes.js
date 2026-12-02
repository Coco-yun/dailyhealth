const view = () => import('./OriginalApp.vue')
const pages = { checkin:'/dashboard', checkinForm:'/punch', pets:'/pets', alerts:'/alerts', knowledge:'/knowledge', weekly:'/weekly', ranking:'/ranking', workouts:'/workouts', records:'/records', meals:'/meals', courses:'/courses', leaves:'/leaves', summary:'/admin/summary', focus:'/admin/focus', classes:'/admin/classes', employees:'/admin/students', notice:'/admin/notices', export:'/admin/export', leaveReview:'/admin/leaves', search:'/search' }
const adminPages = new Set(['summary','focus','classes','employees','notice','export','leaveReview'])
const studentPages = new Set(['checkin','checkinForm','alerts','workouts','weekly','ranking','records','meals','courses','leaves'])
export function pathFor(page, tab) { return page === 'profile' ? (tab === 'profile' ? '/center/info' : '/center/records') : pages[page] || '/dashboard' }
export function allowedPath(path, user) {
  if (!user) return '/login'
  if (user.role !== 'admin' && user.mustChangePassword) return '/change-password'
  const home = user.role === 'admin' ? '/admin/summary' : '/dashboard'
  if (/^\/record\/[^/]+$/.test(path)) return path
  if (path === '/center/info' || path === '/center/records') return path
  const page = Object.keys(pages).find(key => pages[key] === path)
  if (!page || (user.role === 'admin' ? studentPages.has(page) : adminPages.has(page))) return home
  return path
}
export const routes = [
  {path:'/login',component:view}, {path:'/change-password',component:view},
  ...Object.entries(pages).map(([page,path]) => ({path,component:view,meta:{page}})),
  {path:'/record/:id',component:view,meta:{detail:true}},
  {path:'/center',component:()=>import('./CenterLayout.vue'),redirect:'/center/info',children:[
    {path:'info',component:view,meta:{page:'profile',tab:'profile'}},
    {path:'records',component:view,meta:{page:'profile',tab:'records'}}
  ]},
  {path:'/:pathMatch(.*)*',component:view}
]
