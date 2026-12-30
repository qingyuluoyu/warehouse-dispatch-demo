<template>
  <main class="order-workspace" :class="{ 'workspace-customer': $route.path === '/user/order' }">
    <header class="work-banner">
      <div class="workspace-width">
        <div class="work-navbar">
          <div class="work-brand">
            <span class="work-mark"><a-icon type="deployment-unit" aria-hidden="true" /></span>
            <strong>库房物流调度</strong>
            <span class="work-demo">模拟演示</span>
          </div>
          <nav class="work-nav" aria-label="工作台导航">
            <div class="work-nav-pages">
              <router-link v-for="page in pages" :key="page.path" :to="page.path" exact-path>{{ page.nav }}</router-link>
            </div>
            <button type="button" @click="switchRole">{{ $sharedDemo.state.access ? '演示入口' : '切换体验身份' }} <a-icon type="swap" aria-hidden="true" /></button>
          </nav>
        </div>
        <div v-if="currentPage" class="work-heading">
          <p><a-icon :type="roleInfo.icon" aria-hidden="true" /> {{ roleInfo.label }}</p>
          <h1>{{ currentPage.title }}</h1>
          <p>{{ currentPage.description }}</p>
        </div>
      </div>
    </header>
    <sync-panel v-if="$sharedDemo.state.access" />
    <router-view :key="$route.path" />
  </main>
</template>

<script>
import SyncPanel from './SyncPanel.vue'
const merchantPages = [
  { path: '/merchant/order', nav: '订单调度', title: '商家调度台', description: '为待派车订单选车，查看派车后的配送进度。' },
  { path: '/merchant/schedule', nav: '车次管理', title: '车次管理', description: '按车次查看配送车辆、停靠顺序和每笔订单的签收状态。' },
  { path: '/merchant/import', nav: '导入订单', title: 'CSV 导入订单', description: '载入样例或选择 CSV，核对订单明细后提交。' }
]

const customerPages = [
  { path: '/user/order', nav: '我的订单', title: '我的订单', description: '选择一笔订单，查看配送进度、车次和收货地址。' },
  { path: '/user/address', nav: '收货地址', title: '收货地址', description: '选择收货点，查看发往这个地址的订单与配送进度。' }
]

const roles = {
  merchant: { icon: 'shop', label: '商家视角', pages: merchantPages },
  customer: { icon: 'user', label: '用户视角', pages: customerPages },
  driver: {
    icon: 'car', label: '司机视角', pages: [
      { path: '/driver/trips', nav: '司机任务', title: '司机配送台', description: '确认发车，逐站签收或上报配送异常。' }
    ]
  }
}

export default {
  name: 'WorkspaceShell',
  components: { SyncPanel },
  computed: {
    roleInfo () {
      return roles[this.$route.meta.previewWorkspace] || roles.customer
    },
    pages () {
      return this.roleInfo.pages
    },
    currentPage () {
      return this.pages.find(page => page.path === this.$route.path)
    }
  },
  methods: {
    switchRole () {
      this.$router.push('/login')
    }
  }
}
</script>

<style src="./workspace.less" lang="less"></style>
<style src="./logistics.less" lang="less"></style>
<style src="./pilot.less" lang="less"></style>
