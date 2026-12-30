<template>
  <section class="workspace-panel queue-panel" aria-labelledby="orders-heading">
    <header class="queue-head">
      <div>
        <h2 id="orders-heading">{{ merchant ? '订单队列' : '订单列表' }}</h2>
        <p v-if="!loading && !error">{{ filterLabel }} · {{ records.length }} 笔</p>
      </div>
      <button v-if="filter !== 'all'" class="work-link" type="button" @click="$emit('filter-all')">
        全部订单 <a-icon type="right" aria-hidden="true" />
      </button>
    </header>
    <label class="order-search">
      <a-icon type="search" aria-hidden="true" />
      <input type="search" aria-label="搜索订单" :value="query" placeholder="搜索订单号或商品"
        @input="$emit('search', $event.target.value)">
    </label>
    <div v-if="loading" class="queue-message" role="status">正在读取订单…</div>
    <div v-else-if="error" class="queue-message" role="alert">
      <p>{{ error }}</p>
      <button type="button" class="work-secondary" @click="$emit('refresh')">重试</button>
    </div>
    <ul v-else-if="records.length" class="queue-list">
      <li v-for="order in records" :key="order.id" :data-order-code="order.code">
        <button class="queue-order" :class="{ 'queue-order-active': selectedId === order.id }"
          :aria-pressed="selectedId === order.id" type="button" @click="$emit('select', order.id)">
          <span class="queue-order-icon" aria-hidden="true"><a-icon :type="orderIcon(order)" /></span>
          <span class="queue-order-main">
            <strong>{{ orderTitle(order) }}</strong>
            <span class="queue-order-meta"><span class="order-code">{{ order.code }}</span><span>{{ formatTime(order.createDate) }}</span></span>
          </span>
          <span class="queue-order-end">
            <span class="order-tag" :class="'tag-' + orderStatus(order, merchant).tone">{{ orderStatus(order, merchant).label }}</span>
            <span class="queue-order-hint">{{ merchant && order.status === 'exception' ? '处理改派' : merchant && canDispatch(order) ? '查看派车任务' : '查看进度' }} <a-icon type="right" aria-hidden="true" /></span>
          </span>
        </button>
      </li>
    </ul>
    <div v-else class="queue-message">
      <a-icon type="inbox" aria-hidden="true" />
      <p>{{ query ? '没有匹配的订单' : '这个状态下暂无订单' }}</p>
      <button v-if="query" type="button" class="work-link" @click="$emit('search', '')">清除搜索</button>
      <button v-else-if="filter !== 'all'" type="button" class="work-link" @click="$emit('filter-all')">查看全部订单</button>
    </div>
    <p v-if="truncated" class="queue-limit">当前显示最新 50 笔订单</p>
  </section>
</template>

<script>
import { canDispatch, formatTime, orderStatus, orderTitle } from './orders'

const orderIcons = { pending: 'inbox', transit: 'car', delivered: 'check-circle' }

export default {
  name: 'OrderQueue',
  props: {
    merchant: Boolean,
    filter: String,
    filterLabel: String,
    query: String,
    records: Array,
    selectedId: Number,
    loading: Boolean,
    truncated: Boolean,
    error: String
  },
  methods: {
    canDispatch,
    formatTime,
    orderStatus,
    orderTitle,
    orderIcon (order) {
      return orderIcons[orderStatus(order, this.merchant).group] || 'profile'
    }
  }
}
</script>
