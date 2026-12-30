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
            <button type="button" @click="switchRole">切换体验身份 <a-icon type="swap" aria-hidden="true" /></button>
          </nav>
        </div>
        <div v-if="currentPage" class="work-heading">
          <p><a-icon :type="merchant ? 'shop' : 'user'" aria-hidden="true" /> {{ merchant ? '商家视角' : '用户视角' }}</p>
          <h1>{{ currentPage.title }}</h1>
          <p>{{ currentPage.description }}</p>
        </div>
      </div>
    </header>
    <router-view :key="$route.path" />
  </main>
</template>

<script>
const merchantPages = [
  { path: '/merchant/order', nav: '订单调度', title: '商家调度台', description: '为待派车订单选车，查看派车后的配送进度。' },
  { path: '/merchant/schedule', nav: '车次管理', title: '车次管理', description: '按车次查看配送车辆、停靠顺序和每笔订单的签收状态。' }
]

const customerPages = [
  { path: '/user/order', nav: '我的订单', title: '我的订单', description: '选择一笔订单，查看配送进度、车次和收货地址。' },
  { path: '/user/address', nav: '收货地址', title: '收货地址', description: '选择收货点，查看发往这个地址的订单与配送进度。' }
]

export default {
  name: 'WorkspaceShell',
  computed: {
    merchant () {
      return this.$route.meta.previewWorkspace === 'merchant'
    },
    pages () {
      return this.merchant ? merchantPages : customerPages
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
