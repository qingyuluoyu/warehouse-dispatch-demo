<template>
  <main class="login-shell">
    <section class="login-hero" aria-labelledby="site-title">
      <div class="hero-brand">
        <a-icon type="deployment-unit" />
        <span>库房物流调度</span>
      </div>
      <div class="hero-copy">
        <p class="hero-location">张家口 · 下花园演示仓</p>
        <h1 id="site-title">从库房出发，<br>看见订单的每一步。</h1>
        <p>从导单派车到司机发车、签收和异常改派，体验同一笔订单的完整过程。</p>
      </div>
      <a class="photo-credit"
        href="https://www.pexels.com/photo/low-angle-shot-of-boxes-standing-on-the-shelves-in-a-warehouse-27111449/"
        target="_blank" rel="noopener noreferrer">仓库摄影 · Ryan Klaus</a>
    </section>

    <div class="login-access">
      <section class="entry" aria-labelledby="entry-title">
        <p class="entry-mode"><span></span> 模拟演示</p>
        <h2 id="entry-title">选择体验身份</h2>
        <section class="shared-entry" aria-labelledby="shared-entry-title">
          <div>
            <h3 id="shared-entry-title">跨设备共享演示</h3>
            <p>电脑派车，手机接单。每场使用独立的模拟订单。</p>
          </div>
          <button v-if="!shared.access" type="button" class="shared-start" :disabled="starting" @click="startShared">
            {{ starting ? '正在创建…' : '创建共享演示' }} <a-icon type="arrow-right" />
          </button>
          <div v-else class="shared-entry-actions">
            <button type="button" class="shared-start" @click="returnShared">返回本场演示</button>
            <button type="button" class="shared-quiet" @click="$sharedDemo.leave()">离开本场</button>
          </div>
          <p v-if="shared.error" class="shared-entry-error" role="alert">{{ shared.error }}</p>
        </section>
        <p class="entry-summary" v-if="!shared.access">也可选择身份，在此浏览器单独体验。</p>
        <div v-if="!shared.access" class="role-grid">
          <button v-for="role in roles" :key="role.path" class="role-button" type="button" @click="$router.push(role.path)">
            <span class="role-icon"><a-icon :type="role.icon" /></span>
            <span class="role-copy"><strong>{{ role.label }}</strong><span>{{ role.description }}</span></span>
            <a-icon class="role-arrow" type="arrow-right" />
          </button>
        </div>
        <p v-if="!shared.access" class="entry-note">单机体验的订单保存在当前浏览器。切换身份可接着体验。</p>
        <div v-if="!shared.access" class="reset-entry">
          <button type="button" @click="reset">重置演示数据</button>
          <span v-if="resetDone" role="status">已恢复初始样例</span>
        </div>
      </section>
    </div>
  </main>
</template>

<script>
import { rolePaths } from '../shared-demo.js'
const roles = [
  { path: '/merchant/order', icon: 'shop', label: '以商家身份体验', description: '导入订单、分配车辆和异常改派' },
  { path: '/driver/trips', icon: 'car', label: '以司机身份体验', description: '确认发车、逐站签收或上报异常' },
  { path: '/user/order', icon: 'user', label: '以用户身份体验', description: '查看商品明细、收货地址和配送进度' }
]

export default {
  name: 'DemoLanding',
  data: () => ({ roles, resetDone: false, starting: false }),
  computed: { shared () { return this.$sharedDemo.state } },
  methods: {
    async startShared() {
      this.starting = true
      this.shared.error = ''
      try {
        await this.$sharedDemo.start()
        this.$router.push({ path: rolePaths.merchant, query: { share: '1' } })
      } catch (error) {
        this.shared.error = error.status ? error.message : '暂时无法创建共享演示，请稍后重试。'
      } finally {
        this.starting = false
      }
    },
    returnShared() {
      this.$router.push(rolePaths[this.shared.access.role])
    },
    async reset() {
      await this.$resetDemo()
      this.resetDone = true
    }
  }
}
</script>

<style src="./landing.less" lang="less" scoped></style>
<style src="./preview/shared.less" lang="less"></style>
