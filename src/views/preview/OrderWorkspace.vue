<template>
  <div class="workspace-width work-body">
    <div class="work-summary pilot-order-metrics" aria-label="按订单状态筛选">
      <button v-for="metric in metrics" :key="metric.id" class="summary-item"
        :class="{ 'summary-active': filter === metric.id }" :aria-pressed="filter === metric.id"
        type="button" @click="setFilter(filter === metric.id ? 'all' : metric.id)">
        <span class="summary-icon" :class="'summary-' + metric.id"><a-icon :type="metric.icon" aria-hidden="true" /></span>
        <span>
          <span class="summary-label">{{ metric.label }}</span>
          <strong>{{ ordersLoaded ? counts[metric.id] : '—' }}</strong>
        </span>
        <a-icon class="summary-arrow" type="right" aria-hidden="true" />
      </button>
    </div>

    <div class="work-section-bar">
      <span>样例订单<span class="work-separator">·</span> {{ ordersLoaded ? orders.length + ' 笔' : '加载中' }}</span>
      <button class="work-link" type="button" :disabled="ordersLoading || dispatching" @click="refreshOrders()">
        <a-icon :type="ordersLoading ? 'loading' : 'reload'" aria-hidden="true" /> 刷新状态
      </button>
    </div>

    <div class="work-columns">
      <order-queue :merchant="merchant" :filter="filter" :filter-label="filterLabel" :query="query"
        :records="visibleOrders" :selected-id="selectedId" :loading="ordersLoading && !ordersLoaded"
        :error="ordersError" :truncated="orderTotal > orders.length"
        @select="chooseOrder" @search="search" @filter-all="setFilter('all')" @refresh="refreshOrders()" />
      <order-inspector :merchant="merchant" :order="selectedOrder" :detail="detail"
        :loading="detailLoading" :error="detailError" :vehicles="vehicles"
        :vehicles-loading="vehiclesLoading" :vehicles-error="vehiclesError"
        :dispatching="dispatching" :dispatch-error="dispatchError" :notice="notice"
        @dispatch="assignVehicle" @reload="loadDetail" @reload-vehicles="loadVehicles"
        @open-customer="switchRole" />
    </div>
  </div>

</template>

<script>
import OrderQueue from './OrderQueue.vue'
import OrderInspector from './OrderInspector.vue'
import { canDispatch, orderStatus, orderTitle } from './orders'

export default {
  name: 'OrderWorkspace',
  components: { OrderQueue, OrderInspector },
  data () {
    const merchant = this.$route.path === '/merchant/order'
    return {
      merchant, orders: [], orderTotal: 0, ordersLoading: false, ordersLoaded: false, ordersError: '',
      filter: merchant ? 'pending' : 'all', query: '', selectedId: null,
      detail: null, detailLoading: false, detailError: '', detailRequest: 0,
      vehicles: [], vehiclesLoading: false, vehiclesError: '',
      dispatching: false, dispatchError: '', lastDispatch: null
    }
  },
  computed: {
    currentUser () {
      return this.$store.state.account.user
    },
    metrics () {
      return [
        { id: 'pending', label: this.merchant ? '待派车' : '等待派车', icon: 'inbox' },
        { id: 'assigned', label: '待发车', icon: 'schedule' },
        { id: 'transit', label: '配送中', icon: 'car' },
        { id: 'delivered', label: '已收货', icon: 'check-circle' },
        { id: 'exception', label: '异常待改派', icon: 'profile' }
      ]
    },
    counts () {
      const counts = { pending: 0, assigned: 0, transit: 0, delivered: 0, exception: 0, other: 0 }
      this.orders.forEach(order => { counts[orderStatus(order, this.merchant).group]++ })
      return counts
    },
    filterLabel () {
      const active = this.metrics.find(metric => metric.id === this.filter)
      return active ? active.label : '全部订单'
    },
    selectedOrder () {
      return this.orders.find(order => order.id === this.selectedId) || null
    },
    visibleOrders () {
      const term = this.query.trim().toLowerCase()
      return this.orders.filter(order => {
        const matchesStatus = this.filter === 'all' || orderStatus(order, this.merchant).group === this.filter
        const matchesSearch = !term || order.code.toLowerCase().includes(term) || orderTitle(order).toLowerCase().includes(term)
        return matchesStatus && matchesSearch
      })
    },
    notice () {
      return this.lastDispatch && this.lastDispatch.id === this.selectedId ? this.lastDispatch.message : ''
    }
  },
  watch: {
    selectedId () {
      this.dispatchError = ''
      this.loadDetail()
    },
    '$route.query.order' (code) {
      const order = this.orders.find(item => item.code === code)
      if (!order) return
      if (!this.visibleOrders.some(item => item.id === order.id)) {
        this.filter = 'all'
        this.query = ''
      }
      this.selectedId = order.id
    },
    '$demoUpdates.revision' () {
      this.refreshOrders()
      if (this.merchant) this.loadVehicles()
    }
  },
  mounted () {
    this.refreshOrders()
    if (this.merchant) this.loadVehicles()
  },
  beforeDestroy () {
    this.detailRequest++
  },
  methods: {
    async refreshOrders (preferredId) {
      if (this.ordersLoading) return false
      this.ordersLoading = true
      this.ordersError = ''
      try {
        const scope = this.merchant ? 'merchantId' : 'userId'
        const { data } = await this.$get('/cos/order-info/page', { current: 1, size: 50, [scope]: this.currentUser.userId })
        if (data.code !== 0 || !data.data || !Array.isArray(data.data.records)) throw new Error('Orders unavailable')
        const initial = !this.ordersLoaded
        this.orders = data.data.records
        this.orderTotal = Number(data.data.total)
        this.ordersLoaded = true
        const linked = initial && this.orders.find(order => order.code === this.$route.query.order)
        const inTransit = initial && !this.merchant && this.orders.find(order => String(order.status) === '2')
        if (initial && this.merchant && (linked || !this.counts.pending)) this.filter = 'all'
        const previousId = this.selectedId
        const previous = this.orders.find(order => order.id === previousId)
        if (!preferredId && previous && this.filter !== 'all' &&
          orderStatus(previous, this.merchant).group !== this.filter) this.filter = 'all'
        this.selectVisible(preferredId || (linked && linked.id) || previousId || (inTransit && inTransit.id))
        if (this.selectedId && previousId === this.selectedId) this.loadDetail()
        return true
      } catch (error) {
        this.ordersError = '暂时无法读取订单，请刷新后重试。'
        return false
      } finally {
        this.ordersLoading = false
      }
    },
    selectVisible (preferredId) {
      const order = this.visibleOrders.find(item => item.id === preferredId) || this.visibleOrders[0]
      this.selectedId = order ? order.id : null
    },
    setFilter (filter) {
      this.filter = filter
      this.selectVisible(this.selectedId)
    },
    search (query) {
      this.query = query
      this.selectVisible(this.selectedId)
    },
    chooseOrder (id) {
      this.selectedId = id
      if (window.matchMedia('(max-width: 760px)').matches) {
        this.$nextTick(() => {
          const panel = this.$el.querySelector('#inspector-heading')
          if (panel) panel.focus()
        })
      }
    },
    async loadDetail () {
      const request = ++this.detailRequest
      const order = this.selectedOrder
      this.detail = null
      this.detailError = ''
      this.detailLoading = !!order
      if (!order) return
      try {
        const { data } = await this.$get('/cos/order-info/' + order.id)
        if (data.code !== 0 || !data.order) throw new Error('Order unavailable')
        if (request === this.detailRequest) this.detail = data
      } catch (error) {
        if (request === this.detailRequest) this.detailError = '暂时无法读取这笔订单。'
      } finally {
        if (request === this.detailRequest) this.detailLoading = false
      }
    },
    async loadVehicles () {
      if (this.vehiclesLoading) return
      this.vehiclesLoading = true
      this.vehiclesError = ''
      try {
        const { data } = await this.$get('/cos/vehicle-info/selectVehicleByMerchant/' + this.currentUser.userId)
        if (data.code !== 0 || !Array.isArray(data.data)) throw new Error('Vehicles unavailable')
        this.vehicles = data.data
      } catch (error) {
        this.vehicles = []
        this.vehiclesError = '车辆列表暂时无法读取。'
      } finally {
        this.vehiclesLoading = false
      }
    },
    async assignVehicle (vehicleId) {
      const order = this.selectedOrder
      const vehicle = this.vehicles.find(item => item.id === vehicleId)
      if (this.dispatching || this.ordersLoading || !this.merchant || !vehicle || !canDispatch(order)) return
      this.dispatching = true
      this.dispatchError = ''
      try {
        const { data } = await this.$post('/cos/schedule-info/orderBindSchedule', { vehicleId, orderId: order.id })
        if (data.code !== 0) throw new Error(data.message)
        this.lastDispatch = { id: order.id, message: (order.status === 'exception' ? '已改派 · ' : '已派车 · ') + vehicle.vehicleNumber }
        this.query = ''
        this.filter = 'assigned'
        await this.refreshOrders(order.id)
        this.loadVehicles()
      } catch (error) {
        await this.refreshOrders(order.id)
        this.dispatchError = error.message || '本次派车未能确认，请核对最新状态。'
      } finally {
        this.dispatching = false
      }
    },
    switchRole (orderCode) {
      const query = { order: orderCode }
      const openCustomer = () => this.$router.push({ path: '/user/order', query }, () => {})
      if (this.$route.query.order === orderCode) {
        openCustomer()
      } else {
        this.$router.replace({ path: this.$route.path, query: { ...this.$route.query, ...query } }, openCustomer)
      }
    }
  }
}
</script>
