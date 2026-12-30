<template>
  <section id="selected-order" class="workspace-panel inspector-panel" aria-labelledby="inspector-heading">
    <header class="inspector-head">
      <div>
        <h2 id="inspector-heading" tabindex="-1">{{ merchant ? '订单与派车' : '配送进度' }}</h2>
        <p v-if="order" class="order-code">{{ order.code }}</p>
      </div>
      <span v-if="order" class="order-tag" :class="'tag-' + status.tone">{{ status.label }}</span>
    </header>

    <div v-if="!order" class="inspector-empty">选择一笔订单，查看收货地址与配送状态。</div>
    <template v-else>
      <div v-if="notice" class="order-notice" role="status">
        <a-icon type="check-circle" aria-hidden="true" />
        <div>
          <strong>{{ notice }}</strong>
          <button v-if="!sharedMerchant" type="button" class="work-link" @click="$emit('open-customer', order.code)">
            到用户端查看此单 <a-icon type="right" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div v-if="loading" class="inspector-empty" role="status">正在读取订单详情…</div>
      <div v-else-if="error" class="inspector-empty" role="alert">
        <p>{{ error }}</p>
        <button type="button" class="work-secondary" @click="$emit('reload')">重试</button>
      </div>
      <template v-else-if="detail">
        <div class="delivery-destination">
          <span class="destination-icon"><a-icon type="environment" aria-hidden="true" /></span>
          <div>
            <span>收货地址</span>
            <strong>{{ addressName }}</strong>
            <span v-if="addressArea">{{ addressArea }}</span>
            <router-link v-if="!merchant && detail.address && detail.address.id" class="work-link"
              :to="{ path: '/user/address', query: { address: String(detail.address.id) } }">
              查看收货点 <a-icon type="right" aria-hidden="true" />
            </router-link>
          </div>
        </div>

        <a v-if="sharedMerchant" class="work-link" :href="$sharedDemo.invitation('customer', { order: order.code })"
          target="_blank" rel="noopener noreferrer">打开此单的用户进度 <a-icon type="right" /></a>

        <div v-if="order.status === 'exception' && order.issue" class="pilot-callout pilot-error">
          <strong>配送异常 · {{ order.issue.reason }}</strong>
          <p>{{ merchant ? '请选择另一辆车重新派送。' : '商家正在安排改派。' }}</p>
        </div>

        <form v-if="merchant && dispatchable" class="assignment-box" @submit.prevent="$emit('dispatch', vehicleId)">
          <div class="assignment-heading">
            <h3>{{ order.status === 'exception' ? '异常改派' : '分配配送车辆' }}</h3>
            <span v-if="!vehiclesLoading && !vehiclesError">{{ availableVehicles.length }} 辆可选</span>
          </div>
          <p v-if="vehiclesError" class="assignment-error" role="alert">
            {{ vehiclesError }} <button type="button" class="work-link" @click="$emit('reload-vehicles')">重试</button>
          </p>
          <div class="assignment-controls">
            <label>
              <span class="workspace-sr-only">配送车辆</span>
              <select v-model.number="vehicleId" aria-label="配送车辆" :disabled="vehiclesLoading || dispatching || !availableVehicles.length">
                <option v-if="!availableVehicles.length" :value="null">{{ vehiclesLoading ? '正在读取车辆…' : '暂无可选车辆' }}</option>
                <option v-for="vehicle in availableVehicles" :key="vehicle.id" :value="vehicle.id">
                  {{ vehicle.name }} · {{ vehicle.vehicleNumber || vehicle.vehicleNo }}
                </option>
              </select>
            </label>
            <button type="submit" class="work-primary" :disabled="!vehicleId || vehiclesLoading || dispatching || !!vehiclesError">
              {{ dispatching ? '正在提交…' : order.status === 'exception' ? '确认改派' : '确认派车' }} <a-icon v-if="!dispatching" type="arrow-right" aria-hidden="true" />
            </button>
          </div>
          <p v-if="dispatchError" class="assignment-error" role="alert">{{ dispatchError }}</p>
          <p v-else class="assignment-note">{{ vehicleSchedule ? '该车已有待发车次，本单将加入 ' + vehicleSchedule + '。' : '派车后进入待发车，司机确认发车后才会显示配送中。' }}</p>
        </form>

        <div v-if="deliveryStep !== null" class="order-journey">
          <div class="journey-heading">
            <h3>配送节点</h3>
            <router-link v-if="merchant && order.scheduleCode" class="work-link order-code schedule-code"
              :to="{ path: '/merchant/schedule', query: { trip: order.scheduleCode } }">
              {{ order.scheduleCode }} <a-icon type="right" aria-hidden="true" />
            </router-link>
            <span v-else-if="order.scheduleCode" class="order-code schedule-code">{{ order.scheduleCode }}</span>
          </div>
          <ol class="journey-steps" aria-label="配送状态时间线">
            <li v-for="(step, index) in steps" :key="step" :class="{ 'journey-done': index < deliveryStep, 'journey-current': index === deliveryStep }"
              :aria-current="index === deliveryStep ? 'step' : null">
              <span class="journey-dot"><a-icon v-if="index < deliveryStep" type="check" aria-hidden="true" /></span>
              <span>{{ step }}</span>
            </li>
          </ol>
          <p class="journey-summary">{{ deliverySummary }}</p>
          <a v-if="sharedMerchant && order.status === 'assigned' && order.scheduleCode" class="work-link"
            :href="$sharedDemo.invitation('driver', { trip: order.scheduleCode })" target="_blank" rel="noopener noreferrer">
            打开此车次的手机司机链接 <a-icon type="right" />
          </a>
          <router-link v-else-if="merchant && order.status === 'assigned' && order.scheduleCode" class="work-link"
            :to="{ path: '/driver/trips', query: { trip: order.scheduleCode } }">
            到司机端确认发车 <a-icon type="right" aria-hidden="true" />
          </router-link>
        </div>

        <details v-if="order.events && order.events.length" class="pilot-history">
          <summary>履约记录 · {{ order.events.length }} 条</summary>
          <ol>
            <li v-for="(item, index) in order.events" :key="index">
              <div><strong>{{ item.label }}</strong><span>{{ item.summary }}</span></div>
              <time>{{ formatTime(item.at) }}</time>
            </li>
          </ol>
        </details>

        <div class="order-goods">
          <div class="goods-heading"><h3>商品明细</h3><span>{{ formatAmount(order.afterOrderPrice) }}</span></div>
          <ul v-if="detail.orderItem && detail.orderItem.length">
            <li v-for="item in detail.orderItem" :key="item.id"><span>{{ item.dishesName || '商品' }}</span><span>× {{ item.amount }}</span></li>
          </ul>
          <p v-else>暂无商品明细</p>
        </div>
      </template>
    </template>
  </section>
</template>

<script>
import { canDispatch, formatAmount, formatTime, orderStatus } from './orders'

export default {
  name: 'OrderInspector',
  props: {
    merchant: Boolean,
    order: Object,
    detail: Object,
    loading: Boolean,
    error: String,
    vehicles: { type: Array, default: () => [] },
    vehiclesLoading: Boolean,
    vehiclesError: String,
    dispatching: Boolean,
    dispatchError: String,
    notice: String
  },
  data () {
    return { vehicleId: null }
  },
  computed: {
    sharedMerchant () { return this.merchant && this.$sharedDemo.state.access?.role === 'merchant' },
    status () {
      return orderStatus(this.order, this.merchant)
    },
    dispatchable () {
      return canDispatch(this.order)
    },
    availableVehicles () {
      const previous = this.order && this.order.status === 'exception' ? this.order.issue?.vehicleId : null
      return this.vehicles.filter(vehicle => vehicle.id !== previous)
    },
    addressName () {
      return this.detail.address ? this.detail.address.address || '暂无详细地址' : '暂无收货地址'
    },
    addressArea () {
      const address = this.detail.address
      return address ? [address.province, address.city, address.area].filter(Boolean).join(' · ') : ''
    },
    deliveryStep () {
      const step = { '1': 0, assigned: 1, '2': 2, '3': 3, exception: 2 }[String(this.detail.order.status)]
      return step === undefined ? null : step
    },
    steps () {
      return ['订单已建', '车辆已派', '配送中', '已收货']
    },
    deliverySummary () {
      const order = this.detail.order
      const serviceDate = formatTime(order.serviceDate)
      if (this.deliveryStep === 3) return serviceDate ? '收货时间 ' + serviceDate : '订单已收货。'
      if (order.status === 'exception') return '本次配送出现异常，等待改派。'
      if (this.deliveryStep === 2) return '订单已交给配送车辆。'
      if (this.deliveryStep === 1) return '车次已安排，等待司机确认发车。'
      return '等待商家分配车辆。'
    },
    vehicleSchedule () {
      const vehicle = this.vehicles.find(item => item.id === this.vehicleId)
      return vehicle ? vehicle.scheduleCode : null
    }
  },
  watch: {
    availableVehicles: {
      immediate: true,
      handler (vehicles) {
        if (!vehicles.some(vehicle => vehicle.id === this.vehicleId)) {
          const preferred = vehicles.find(vehicle => !vehicle.scheduleCode && !vehicle.activeScheduleCode) || vehicles[0]
          this.vehicleId = preferred ? preferred.id : null
        }
      }
    }
  },
  methods: { formatAmount, formatTime }
}
</script>
