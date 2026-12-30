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
        <p class="entry-summary">选择角色即可进入，有现成的样例订单。</p>
        <div class="role-grid">
          <button v-for="role in roles" :key="role.path" class="role-button" type="button" @click="$router.push(role.path)">
            <span class="role-icon"><a-icon :type="role.icon" /></span>
            <span class="role-copy"><strong>{{ role.label }}</strong><span>{{ role.description }}</span></span>
            <a-icon class="role-arrow" type="arrow-right" />
          </button>
        </div>
        <p class="entry-note">模拟订单和操作记录保存在当前浏览器。切换身份可接着体验。</p>
        <div class="reset-entry">
          <button type="button" @click="reset">重置演示数据</button>
          <span v-if="resetDone" role="status">已恢复初始样例</span>
        </div>
      </section>
    </div>
  </main>
</template>

<script>
const roles = [
  { path: '/merchant/order', icon: 'shop', label: '以商家身份体验', description: '导入订单、分配车辆和异常改派' },
  { path: '/driver/trips', icon: 'car', label: '以司机身份体验', description: '确认发车、逐站签收或上报异常' },
  { path: '/user/order', icon: 'user', label: '以用户身份体验', description: '查看商品明细、收货地址和配送进度' }
]

export default {
  name: 'DemoLanding',
  data: () => ({ roles, resetDone: false }),
  methods: {
    async reset() {
      await this.$resetDemo()
      this.resetDone = true
    }
  }
}
</script>

<style src="./landing.less" lang="less" scoped></style>
