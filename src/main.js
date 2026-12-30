import Vue from 'vue'
import VueRouter from 'vue-router'
import { createDemo, demoRoles } from './demo.js'
import Icon from './icons.js'
import Landing from './views/Landing.vue'
import WorkspaceShell from './views/preview/WorkspaceShell.vue'
import OrderWorkspace from './views/preview/OrderWorkspace.vue'
import TripWorkspace from './views/preview/TripWorkspace.vue'
import AddressWorkspace from './views/preview/AddressWorkspace.vue'
import './site.css'

Vue.config.productionTip = false
Vue.use(VueRouter)
Vue.component('a-icon', Icon)

function getStorage() {
  try { return window.localStorage } catch { return null }
}

const demo = createDemo(getStorage(), navigator.locks)
const router = new VueRouter({
  scrollBehavior(_to, _from, saved) { return saved || { x: 0, y: 0 } },
  routes: [
    { path: '/login', component: Landing },
    {
      path: '/',
      component: WorkspaceShell,
      children: [
        { path: '', redirect: '/login' },
        { path: 'merchant/order', component: OrderWorkspace, meta: { previewWorkspace: 'merchant' } },
        { path: 'merchant/schedule', component: TripWorkspace, meta: { previewWorkspace: 'merchant' } },
        { path: 'user/order', component: OrderWorkspace, meta: { previewWorkspace: 'customer' } },
        { path: 'user/address', component: AddressWorkspace, meta: { previewWorkspace: 'customer' } }
      ]
    },
    { path: '*', redirect: '/login' }
  ]
})

const account = Vue.observable({ user: {} })
router.beforeEach((to, _from, next) => {
  account.user = demoRoles[to.meta.previewWorkspace] || {}
  next()
})

Vue.prototype.$store = { state: { account } }
Vue.prototype.$get = function(path, params) {
  return demo.request(this.$route.meta.previewWorkspace, path, params)
}
Vue.prototype.$resetDemo = demo.reset

new Vue({ router, render: h => h('router-view') }).$mount('#app')
