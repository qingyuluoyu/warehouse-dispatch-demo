<template>
  <section id="trip-inspector" class="workspace-panel trip-inspector" aria-labelledby="trip-heading">
    <header class="inspector-head">
      <div>
        <h2 id="trip-heading" tabindex="-1">配送站点</h2>
        <p v-if="trip" class="order-code">{{ trip.scheduleCode }}</p>
      </div>
      <span v-if="trip" class="order-tag" :class="complete ? 'tag-complete' : 'tag-travel'">
        {{ complete ? '已完成' : '配送中' }}
      </span>
    </header>
    <div v-if="!trip" class="inspector-empty">选择一个车次，查看配送车辆和停靠站点。</div>
    <template v-else>
      <div class="trip-run-summary">
        <div class="trip-vehicle-name">
          <span class="destination-icon"><a-icon type="car" aria-hidden="true" /></span>
          <div><strong>{{ trip.name || '配送车辆' }}</strong><span>{{ trip.vehicleNumber || trip.vehicleNo }}</span></div>
        </div>
        <div class="trip-progress">
          <div><span>签收进度</span><strong>{{ trip.overOrderCount }} / {{ trip.orderCount }} 单</strong></div>
          <progress :value="Number(trip.overOrderCount)" :max="Math.max(Number(trip.orderCount), 1)" aria-label="本车次订单签收进度">
            {{ trip.overOrderCount }} / {{ trip.orderCount }}
          </progress>
        </div>
      </div>
      <div v-if="loading" class="inspector-empty" role="status">正在读取停靠明细…</div>
      <div v-else-if="error" class="inspector-empty" role="alert">
        <p>{{ error }}</p>
        <button type="button" class="work-secondary" @click="$emit('retry')">重试</button>
      </div>
      <ol v-else-if="stops.length" class="trip-route" aria-label="按配送顺序排列的停靠点">
        <li v-if="detail.merchant && detail.merchant.address" class="trip-origin">
          <span class="route-marker"><a-icon type="home" aria-hidden="true" /></span>
          <div class="route-stop-main"><strong>出发仓库</strong><p>{{ detail.merchant.address }}</p></div>
        </li>
        <li v-for="(stop, index) in stops" :key="stop.item.id">
          <span class="route-marker" :aria-label="'第 ' + (index + 1) + ' 站'">{{ index + 1 }}</span>
          <div class="route-stop-main">
            <strong>{{ stop.address && stop.address.address ? stop.address.address : '暂无地址名称' }}</strong>
            <p>{{ orderTitle(stop.order) }} <span class="work-separator">·</span> <span class="order-code">{{ stop.order.code }}</span></p>
          </div>
          <div class="route-stop-actions">
            <span class="order-tag" :class="signed(stop) ? 'tag-complete' : 'tag-travel'">{{ signed(stop) ? '已签收' : '待签收' }}</span>
            <router-link class="work-link" :to="{ path: '/merchant/order', query: { order: stop.order.code } }">
              查看订单 <a-icon type="right" aria-hidden="true" />
            </router-link>
          </div>
        </li>
      </ol>
      <div v-else class="inspector-empty">这个车次暂无停靠明细。</div>
    </template>
  </section>
</template>

<script>
import { orderTitle } from './orders'
import { tripIsComplete } from './trips'

export default {
  name: 'TripInspector',
  props: { trip: Object, detail: Object, loading: Boolean, error: String },
  computed: {
    complete () {
      return tripIsComplete(this.trip)
    },
    stops () {
      const rows = this.detail ? this.detail.schedule : []
      return rows.slice().sort((left, right) => Number(left.item.indexNo) - Number(right.item.indexNo))
    }
  },
  methods: {
    orderTitle,
    signed (stop) {
      return String(stop.item.status) === '1'
    }
  }
}
</script>
