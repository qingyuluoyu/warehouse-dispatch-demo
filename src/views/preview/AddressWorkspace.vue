<template>
  <div class="workspace-width work-body address-workspace">
    <div v-if="loading && !loaded" class="workspace-panel queue-message" role="status">正在读取收货点与订单…</div>
    <div v-else-if="error" class="workspace-panel queue-message" role="alert">
      <p>{{ error }}</p><button type="button" class="work-secondary" @click="loadAddresses">重试</button>
    </div>
    <div v-else-if="!addresses.length" class="workspace-panel queue-message">
      <a-icon type="environment" aria-hidden="true" /><p>演示账户暂无收货地址。</p>
      <router-link class="work-link" to="/user/order">返回我的订单</router-link>
    </div>
    <template v-else>
      <section aria-labelledby="address-list-heading">
        <h2 id="address-list-heading" class="workspace-sr-only">选择收货点</h2>
        <ul class="address-cards">
          <li v-for="address in addresses" :key="address.id" :data-address-code="address.code">
            <button class="address-card" type="button" :class="{ 'address-card-selected': selectedId === address.id }"
              :aria-pressed="selectedId === address.id" @click="selectAddress(address.id)">
              <span class="address-card-top">
                <span class="address-pin"><a-icon type="environment" aria-hidden="true" /></span>
                <span v-if="inTransitCount(address.id)" class="order-tag tag-travel">{{ inTransitCount(address.id) }} 单配送中</span>
                <span v-else class="address-area">{{ address.area || address.city }}</span>
              </span>
              <strong>{{ address.address || '未填写详细地址' }}</strong>
              <span class="address-region">{{ region(address) }}</span>
              <span class="address-card-bottom"><span>{{ ordersAt(address.id).length }} 笔关联订单</span><a-icon type="right" aria-hidden="true" /></span>
            </button>
          </li>
        </ul>
      </section>

      <div class="work-section-bar">
        <span>{{ addresses.length }} 个模拟收货点</span>
        <button type="button" class="work-link" :disabled="loading" @click="loadAddresses">
          <a-icon :type="loading ? 'loading' : 'reload'" aria-hidden="true" /> 刷新记录
        </button>
      </div>

      <div v-if="selected" class="address-details-grid">
        <section class="workspace-panel address-summary" aria-labelledby="address-details-heading">
          <h2 id="address-details-heading">收货信息</h2>
          <dl>
            <div><dt>详细地址</dt><dd>{{ selected.address || '暂无' }}</dd></div>
            <div><dt>所在区域</dt><dd>{{ region(selected) || '暂无' }}</dd></div>
            <div><dt>收货人</dt><dd>{{ selected.contactPerson || '暂无' }}</dd></div>
            <div><dt>地址编号</dt><dd class="order-code">{{ selected.code }}</dd></div>
          </dl>
        </section>
        <section class="workspace-panel address-orders" aria-labelledby="address-orders-heading">
          <header class="queue-head">
            <div><h2 id="address-orders-heading" tabindex="-1">发往此处的订单</h2><p>{{ relatedOrders.length }} 笔关联订单</p></div>
          </header>
          <ul v-if="relatedOrders.length" class="related-order-list">
            <li v-for="order in relatedOrders" :key="order.id" :data-related-order="order.code">
              <div class="related-order-main">
                <strong>{{ orderTitle(order) }}</strong>
                <p class="order-code">{{ order.code }}<span v-if="order.scheduleCode"> · {{ order.scheduleCode }}</span></p>
              </div>
              <span class="order-tag" :class="'tag-' + orderStatus(order, false).tone">{{ orderStatus(order, false).label }}</span>
              <router-link class="work-link" :to="{ path: '/user/order', query: { order: order.code } }">
                查看进度 <a-icon type="right" aria-hidden="true" />
              </router-link>
            </li>
          </ul>
          <div v-else class="queue-message">暂时没有发往这个收货点的订单。</div>
          <p v-if="ordersTotal > orders.length" class="queue-limit">关联结果来自最新 50 笔订单</p>
        </section>
      </div>
    </template>
  </div>
</template>

<script>
import { orderStatus, orderTitle } from './orders'

export default {
  name: 'AddressWorkspace',
  data () {
    return { addresses: [], orders: [], ordersTotal: 0, selectedId: null, loading: false, loaded: false, error: '' }
  },
  computed: {
    selected () {
      return this.addresses.find(address => address.id === this.selectedId) || null
    },
    ordersByAddress () {
      return this.orders.reduce((groups, order) => {
        if (order.addressId != null) {
          const key = String(order.addressId)
          if (!groups[key]) groups[key] = []
          groups[key].push(order)
        }
        return groups
      }, {})
    },
    relatedOrders () {
      return this.ordersAt(this.selectedId)
    }
  },
  watch: {
    '$route.query.address' (id) {
      const address = this.addresses.find(item => String(item.id) === id)
      if (address) this.selectedId = address.id
    },
    '$demoUpdates.revision' () { this.loadAddresses() }
  },
  mounted () { this.loadAddresses() },
  methods: {
    orderTitle,
    orderStatus,
    region (address) {
      return [address.province, address.city, address.area].filter(Boolean).join(' · ')
    },
    ordersAt (addressId) {
      return this.ordersByAddress[String(addressId)] || []
    },
    inTransitCount (addressId) {
      return this.ordersAt(addressId).filter(order => String(order.status) === '2').length
    },
    selectAddress (id) {
      this.selectedId = id
      if (window.matchMedia('(max-width: 760px)').matches) this.$el.querySelector('#address-orders-heading').focus()
    },
    async loadAddresses () {
      if (this.loading) return
      this.loading = true
      this.error = ''
      try {
        const userId = this.$store.state.account.user.userId
        const [addresses, orders] = await Promise.all([
          this.$get('/cos/address-info/listByUserId/' + userId),
          this.$get('/cos/order-info/page', { userId, current: 1, size: 50 })
        ])
        if (addresses.data.code !== 0 || !Array.isArray(addresses.data.data) ||
          orders.data.code !== 0 || !orders.data.data || !Array.isArray(orders.data.data.records)) {
          throw new Error('Address records unavailable')
        }
        this.addresses = addresses.data.data
        this.orders = orders.data.data.records
        this.ordersTotal = Number(orders.data.data.total)
        const preferred = this.selectedId || this.$route.query.address
        const sameAddress = this.addresses.find(item => String(item.id) === String(preferred))
        const activeAddress = this.addresses.find(item => this.inTransitCount(item.id) > 0)
        const selected = sameAddress || activeAddress || this.addresses[0]
        this.selectedId = selected ? selected.id : null
        this.loaded = true
      } catch (error) {
        this.error = '暂时无法读取收货点与关联订单，请重试。'
      } finally {
        this.loading = false
      }
    }
  }
}
</script>
