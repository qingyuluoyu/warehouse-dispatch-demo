<template>
  <div class="workspace-width work-body pilot-body">
    <div class="pilot-grid driver-grid">
      <section class="workspace-panel pilot-panel" aria-labelledby="driver-list">
        <header class="inspector-head">
          <div><h2 id="driver-list">模拟车次</h2><p>选一个车次，按站点完成配送。</p></div>
          <button class="work-link" type="button" :disabled="loading || busy" @click="refresh">刷新</button>
        </header>
        <p v-if="error" class="pilot-error" role="alert">{{ error }}</p>
        <p v-if="loading && !trips.length" class="pilot-feedback" role="status">正在读取车次…</p>
        <ul v-else class="queue-list driver-list">
          <li v-for="trip in trips" :key="trip.scheduleCode" :data-driver-trip="trip.scheduleCode">
            <button type="button" class="queue-order" :class="{ 'queue-order-active': code === trip.scheduleCode }"
              :aria-pressed="code === trip.scheduleCode" :disabled="busy" @click="selectTrip(trip.scheduleCode)">
              <span class="queue-order-icon"><a-icon type="car" /></span>
              <span class="queue-order-main">
                <strong>{{ trip.vehicleNumber }}</strong>
                <span class="queue-order-meta order-code">{{ trip.scheduleCode }} · {{ trip.orderCount }} 站</span>
              </span>
              <span class="order-tag" :class="'tag-' + tripTone(trip.phase)">{{ tripLabel(trip.phase) }}</span>
            </button>
          </li>
        </ul>
        <div v-if="!loading && !trips.length && !error" class="inspector-empty">暂无配送车次。</div>
      </section>

      <section id="driver-task" class="workspace-panel pilot-panel" aria-labelledby="driver-heading">
        <header class="inspector-head">
          <div><h2 id="driver-heading" tabindex="-1">司机任务</h2><p v-if="selected" class="order-code">{{ selected.scheduleCode }}</p></div>
          <span v-if="selected" class="order-tag" :class="'tag-' + tripTone(selected.phase)">{{ tripLabel(selected.phase) }}</span>
        </header>
        <div v-if="incoming" class="pilot-feedback sync-arrival" aria-live="polite">
          <strong>收到待发车次 {{ incoming.scheduleCode }}</strong>
          <button class="work-link" type="button" :disabled="busy" @click="selectTrip(incoming.scheduleCode)">查看新任务</button>
        </div>
        <p v-if="notice" class="pilot-feedback" role="status">{{ notice }}</p>
        <p v-if="actionError" class="pilot-error" role="alert">{{ actionError }}</p>
        <div v-if="!detail" class="inspector-empty">{{ detailLoading ? '正在读取站点…' : '请选择一个模拟车次。' }}</div>
        <template v-else>
          <div class="pilot-callout driver-depart">
            <div>
              <strong>{{ detail.vehicle.name }} · {{ detail.vehicle.vehicleNumber }}</strong>
              <p v-if="detail.departedAt">发车时间 {{ formatTime(detail.departedAt) }}</p>
              <p v-else>核对站点后发车，用户端会同步显示配送中。</p>
            </div>
            <button v-if="detail.phase === 'planned'" type="button" class="work-primary" :disabled="busy"
              @click="run('/demo/trips/depart', {}, '车次已发车。')">确认发车 <a-icon type="arrow-right" /></button>
          </div>
          <ol class="driver-stops" aria-label="配送停靠顺序">
            <li v-for="stop in detail.schedule" :key="stop.item.id" :data-driver-stop="stop.order.code">
              <div class="driver-stop-head">
                <span class="route-marker">{{ stop.item.indexNo }}</span>
                <div><strong>{{ stop.address.address }}</strong><p class="order-code">{{ stop.order.code }}</p></div>
                <span class="order-tag" :class="'tag-' + stopTone(stop.item.status)">{{ stopLabel(stop.item.status) }}</span>
              </div>
              <p class="driver-goods">{{ orderTitle(stop.order) }}</p>
              <p v-if="stop.item.reason" class="driver-goods">异常原因 · {{ stop.item.reason }}</p>
              <div v-if="stop.item.status === '2'" class="pilot-actions driver-actions">
                <button type="button" class="work-primary" :disabled="busy" @click="sign(stop)">确认签收</button>
                <button type="button" class="work-secondary" :disabled="busy" @click="beginException(stop)">上报异常</button>
              </div>
              <form v-if="exceptionId === stop.order.id && stop.item.status === '2'" class="pilot-callout exception-form"
                @submit.prevent="report(stop)">
                <label :for="'exception-' + stop.order.id">异常原因</label>
                <select :id="'exception-' + stop.order.id" v-model="reason" :disabled="busy" required>
                  <option value="" disabled>请选择原因</option>
                  <option v-for="option in exceptionReasons" :key="option" :value="option">{{ option }}</option>
                </select>
                <div class="pilot-actions">
                  <button type="submit" class="work-primary" :disabled="busy || !reason">提交异常</button>
                  <button type="button" class="work-link" :disabled="busy" @click="exceptionId = null">取消</button>
                </div>
              </form>
              <p v-if="shared && stop.item.status === 'exception'" class="driver-goods">商家已收到异常，可从订单调度页改派。</p>
              <router-link v-if="stop.item.status === 'exception' && !shared" class="work-link"
                :to="{ path: '/merchant/order', query: { order: stop.order.code } }">去商家端改派 <a-icon type="right" /></router-link>
              <router-link v-if="stop.item.status === '3' && !shared" class="work-link"
                :to="{ path: '/user/order', query: { order: stop.order.code } }">到用户端看签收 <a-icon type="right" /></router-link>
            </li>
          </ol>
        </template>
      </section>
    </div>
  </div>
</template>

<script>
import { exceptionReasons } from '../../fulfillment.js'
import { formatTime, orderTitle } from './orders.js'
import { stopLabel, stopTone, tripLabel, tripTone } from './trips.js'

const rank = { planned: 0, active: 1, exception: 2, complete: 3 }

export default {
  name: 'DriverWorkspace',
  data: () => ({
    trips: [], code: null, detail: null, loading: false, detailLoading: false, busy: false,
    error: '', actionError: '', notice: '', interacted: false, exceptionId: null, reason: '', detailRequest: 0, exceptionReasons
  }),
  computed: {
    shared () { return !!this.$sharedDemo.state.access },
    selected () { return this.trips.find(trip => trip.scheduleCode === this.code) },
    incoming () {
      return this.shared && this.trips.find(trip => trip.phase === 'planned' && trip.scheduleCode !== this.code)
    }
  },
  watch: {
    '$route.query.trip' (code) {
      this.code = code || null
      this.refresh()
    },
    '$demoUpdates.revision' () { this.refresh() }
  },
  mounted () { this.refresh() },
  beforeDestroy () { this.detailRequest++ },
  methods: {
    formatTime, orderTitle, stopLabel, stopTone, tripLabel, tripTone,
    async refresh () {
      if (this.loading) return
      this.loading = true
      this.error = ''
      try {
        const { data } = await this.$get('/cos/schedule-info/page')
        if (data.code !== 0) throw new Error(data.message)
        this.trips = data.data.records.slice().sort((a, b) => rank[a.phase] - rank[b.phase])
        const code = this.code || this.$route.query.trip
        const current = this.trips.find(trip => trip.scheduleCode === code)
        const next = this.trips[0]
        const follow = this.shared && !this.$route.query.trip &&
          next?.phase === 'planned' && (!this.interacted || !current || ['complete', 'exception'].includes(current.phase))
        await this.load((follow ? next : current || next)?.scheduleCode || null)
      } catch (error) {
        this.error = '暂时无法读取车次，请刷新。'
      } finally {
        this.loading = false
      }
    },
    async load (code) {
      const generation = ++this.detailRequest
      this.code = code
      if (!code) {
        this.detail = null
        return
      }
      this.detailLoading = true
      try {
        const { data } = await this.$get('/cos/schedule-info/querySchedule', { scheduleCode: code })
        if (data.code !== 0) throw new Error(data.message)
        if (generation === this.detailRequest) this.detail = data
      } catch (error) {
        if (generation === this.detailRequest) {
          this.detail = null
          this.actionError = error.message || '暂时无法读取停靠点。'
        }
      } finally {
        if (generation === this.detailRequest) this.detailLoading = false
      }
    },
    selectTrip (code) {
      this.interacted = true
      this.notice = ''
      this.actionError = ''
      this.detail = null
      this.exceptionId = null
      this.load(code)
      if (window.matchMedia('(max-width: 760px)').matches) {
        this.$el.querySelector('#driver-heading')?.focus()
      }
    },
    beginException (stop) {
      this.exceptionId = stop.order.id
      this.reason = ''
    },
    sign (stop) {
      return this.run('/demo/stops/sign', { orderId: stop.order.id }, '已确认签收。')
    },
    report (stop) {
      return this.run('/demo/stops/exception', { orderId: stop.order.id, reason: this.reason }, '已上报异常，商家可改派。')
    },
    async run (path, options, notice) {
      if (this.busy || !this.code) return
      this.busy = true
      this.interacted = true
      this.notice = ''
      this.actionError = ''
      try {
        const { data } = await this.$post(path, { ...options, scheduleCode: this.code })
        if (data.code !== 0) throw new Error(data.message)
        this.notice = notice
        this.exceptionId = null
        await this.refresh()
      } catch (error) {
        this.actionError = error.message || '操作未完成，请刷新状态后重试。'
      } finally {
        this.busy = false
      }
    }
  }
}
</script>
