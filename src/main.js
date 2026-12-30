import Vue from 'vue'
import VueRouter from 'vue-router'
import { createDemo, demoRoles, isDemoStorageKey } from './demo.js'
import { createSharedDemo, rolePaths } from './shared-demo.js'
import Icon from './icons.js'
import Landing from './views/Landing.vue'
import WorkspaceShell from './views/preview/WorkspaceShell.vue'
import OrderWorkspace from './views/preview/OrderWorkspace.vue'
import TripWorkspace from './views/preview/TripWorkspace.vue'
import AddressWorkspace from './views/preview/AddressWorkspace.vue'
import ImportWorkspace from './views/preview/ImportWorkspace.vue'
import DriverWorkspace from './views/preview/DriverWorkspace.vue'
import './site.css'

Vue.config.productionTip = false
Vue.use(VueRouter)
Vue.component('a-icon', Icon)

function getStorage() {
  try { return window.localStorage } catch { return null }
}

const storage = getStorage()
const demo = createDemo(storage, navigator.locks)
const demoUpdates = Vue.observable({ revision: 0 })
const shared = createSharedDemo(Vue.observable, () => { demoUpdates.revision++ })
window.addEventListener('storage', event => {
  if (!shared.state.access && event.storageArea === storage && isDemoStorageKey(event.key)) demoUpdates.revision++
})

const router = new VueRouter({
  scrollBehavior(to, from, saved) {
    return saved || (to.path !== from.path ? { x: 0, y: 0 } : undefined)
  },
  routes: [
    { path: '/login', component: Landing },
    {
      path: '/',
      component: WorkspaceShell,
      children: [
        { path: '', redirect: '/login' },
        { path: 'merchant/order', component: OrderWorkspace, meta: { previewWorkspace: 'merchant' } },
        { path: 'merchant/schedule', component: TripWorkspace, meta: { previewWorkspace: 'merchant' } },
        { path: 'merchant/import', component: ImportWorkspace, meta: { previewWorkspace: 'merchant' } },
        { path: 'driver/trips', component: DriverWorkspace, meta: { previewWorkspace: 'driver' } },
        { path: 'user/order', component: OrderWorkspace, meta: { previewWorkspace: 'customer' } },
        { path: 'user/address', component: AddressWorkspace, meta: { previewWorkspace: 'customer' } }
      ]
    },
    { path: '*', redirect: '/login' }
  ]
})

const account = Vue.observable({ user: {} })
router.beforeEach(async (to, _from, next) => {
  const invite = to.query.invite
  if (invite) {
    try {
      const role = await shared.join(invite)
      const { invite: _, ...query } = to.query
      const path = to.meta.previewWorkspace === role ? to.path : rolePaths[role]
      return next({ path, query, replace: true })
    } catch (error) {
      shared.leave()
      shared.state.error = error.status ? error.message : '暂时无法加入共享演示，请检查网络后重新打开链接。'
      return next({ path: '/login', replace: true })
    }
  }
  const requested = to.meta.previewWorkspace
  const role = shared.state.access?.role
  if (role && requested && requested !== role) return next({ path: rolePaths[role], replace: true })
  account.user = demoRoles[requested] || {}
  next()
})

Vue.prototype.$store = { state: { account } }
Vue.prototype.$demoUpdates = demoUpdates
Vue.prototype.$sharedDemo = shared
Vue.prototype.$get = function(path, params) {
  const source = shared.state.access ? shared : demo
  return source.request(this.$route.meta.previewWorkspace, path, params)
}
Vue.prototype.$post = Vue.prototype.$get
Vue.prototype.$resetDemo = demo.reset

new Vue({ router, render: h => h('router-view') }).$mount('#app')
