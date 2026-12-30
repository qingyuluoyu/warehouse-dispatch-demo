<template>
  <div class="workspace-width work-body trip-workspace">
    <div class="work-summary pilot-trip-metrics" aria-label="按车次状态筛选">
      <button v-for="metric in metrics" :key="metric.id" class="summary-item" type="button"
        :class="{ 'summary-active': filter === metric.id }" :aria-pressed="filter === metric.id" @click="selectFilter(metric.id)">
        <span class="summary-icon" :class="'summary-' + metric.id"><a-icon :type="metric.icon" aria-hidden="true" /></span>
        <span><span class="summary-label">{{ metric.label }}</span><strong>{{ loaded ? metric.count : '—' }}</strong></span>
        <a-icon class="summary-arrow" type="right" aria-hidden="true" />
      </button>
    </div>

    <div class="work-section-bar">
      <span>模拟配送班次</span>
      <button type="button" class="work-link" :disabled="loading" @click="loadTrips()">
        <a-icon :type="loading ? 'loading' : 'reload'" aria-hidden="true" /> 刷新车次
      </button>
    </div>

    <p v-if="tripLinkMissing" class="trip-link-notice" role="status">
      该演示车次已不存在，请从列表选择现有车次。
    </p>

    <div class="work-columns trip-columns">
      <section class="workspace-panel queue-panel" aria-labelledby="trip-list-heading">
        <header class="queue-head">
          <div><h2 id="trip-list-heading">车次列表</h2><p v-if="loaded && !error">{{ visibleTrips.length }} 个车次</p></div>
        </header>
        <label class="order-search">
          <a-icon type="search" aria-hidden="true" />
          <input :value="query" type="search" aria-label="搜索车次" placeholder="搜索车次编号或车辆" @input="search">
        </label>
        <div v-if="loading && !loaded" class="queue-message" role="status">正在读取车次…</div>
        <div v-else-if="error" class="queue-message" role="alert">
          <p>{{ error }}</p><button type="button" class="work-secondary" @click="loadTrips()">重试</button>
        </div>
        <ul v-else-if="visibleTrips.length" class="queue-list">
          <li v-for="trip in visibleTrips" :key="trip.scheduleCode" :data-trip-code="trip.scheduleCode">
            <button class="queue-order" type="button" :class="{ 'queue-order-active': selectedCode === trip.scheduleCode }"
              :aria-pressed="selectedCode === trip.scheduleCode" @click="chooseTrip(trip.scheduleCode)">
              <span class="queue-order-icon"><a-icon type="car" aria-hidden="true" /></span>
              <span class="queue-order-main">
                <strong>{{ trip.vehicleNumber || trip.name }}</strong>
                <span class="queue-order-meta order-code">{{ trip.scheduleCode }}</span>
                <span class="queue-order-meta">{{ trip.orderCount }} 单 <span aria-hidden="true">·</span> {{ tripDistance(trip.totalDistance) }}</span>
              </span>
              <span class="queue-order-end">
                <span class="order-tag" :class="'tag-' + tripTone(trip.phase)">
                  {{ tripLabel(trip.phase) }}
                </span>
                <span class="queue-order-hint">查看站点 <a-icon type="right" aria-hidden="true" /></span>
              </span>
            </button>
          </li>
        </ul>
        <div v-else class="queue-message">没有符合条件的车次。</div>
        <p v-if="total > trips.length" class="queue-limit">当前显示最近 50 个车次</p>
      </section>
      <trip-inspector :trip="selectedTrip" :detail="detail" :loading="detailLoading" :error="detailError" @retry="loadDetail" />
    </div>
  </div>
</template>

<script>
import TripInspector from './TripInspector.vue'
import { tripDistance, tripLabel, tripTone } from './trips.js'

const tripGroup = { planned: 'planned', active: 'transit', complete: 'ended', exception: 'ended' }
const orderOfPhase = { active: 0, planned: 1, exception: 2, complete: 3 }

export default {
  name: 'TripWorkspace',
  components: { TripInspector },
  data () {
    return {
      filter: 'all', query: '', trips: [], total: 0, loaded: false, loading: false, error: '',
      selectedCode: null, tripLinkMissing: false, detail: null, detailLoading: false, detailError: '', detailRequest: 0
    }
  },
  computed: {
    metrics () {
      const count = group => this.trips.filter(trip => tripGroup[trip.phase] === group).length
      return [
        { id: 'all', label: '全部车次', icon: 'schedule', count: this.trips.length },
        { id: 'planned', label: '待发车', icon: 'inbox', count: count('planned') },
        { id: 'transit', label: '配送中', icon: 'car', count: count('transit') },
        { id: 'ended', label: '已结束', icon: 'check-circle', count: count('ended') }
      ]
    },
    visibleTrips () {
      const term = this.query.trim().toLowerCase()
      return this.trips.filter(trip => {
        const state = tripGroup[trip.phase]
        const matchesState = this.filter === 'all' || state === this.filter
        const value = [trip.scheduleCode, trip.vehicleNumber, trip.vehicleNo, trip.name].join(' ').toLowerCase()
        return matchesState && value.includes(term)
      })
    },
    selectedTrip () {
      return this.trips.find(trip => trip.scheduleCode === this.selectedCode) || null
    }
  },
  watch: {
    selectedCode () { this.loadDetail() },
    '$route.query.trip' (trip) {
      if (this.loaded) this.selectLinkedTrip(trip)
    },
    '$demoUpdates.revision' () { this.loadTrips() }
  },
  mounted () { this.loadTrips() },
  beforeDestroy () { this.detailRequest++ },
  methods: {
    tripDistance,
    tripLabel,
    tripTone,
    selectFilter (filter) {
      this.filter = filter
      this.keepVisible(this.selectedCode)
    },
    search (event) {
      this.query = event.target.value
      this.keepVisible(this.selectedCode)
    },
    keepVisible (code) {
      if (this.tripLinkMissing) return
      const trip = this.visibleTrips.find(item => item.scheduleCode === code) || this.visibleTrips[0]
      this.selectedCode = trip ? trip.scheduleCode : null
    },
    selectLinkedTrip (code) {
      const linked = typeof code === 'string' && code.length > 0
      this.tripLinkMissing = linked && !this.trips.some(trip => trip.scheduleCode === code)
      if (this.tripLinkMissing) {
        this.selectedCode = null
        return
      }
      if (linked && !this.visibleTrips.some(trip => trip.scheduleCode === code)) {
        this.filter = 'all'
        this.query = ''
      }
      this.keepVisible(code)
    },
    chooseTrip (code) {
      this.tripLinkMissing = false
      this.selectedCode = code
      if (this.$route.query.trip && this.$route.query.trip !== code) {
        this.$router.replace({ path: this.$route.path, query: { ...this.$route.query, trip: code } }, () => {})
      }
      if (window.matchMedia('(max-width: 760px)').matches) this.$el.querySelector('#trip-heading').focus()
    },
    async loadTrips () {
      if (this.loading) return
      this.loading = true
      this.error = ''
      try {
        const merchantId = this.$store.state.account.user.userId
        const { data } = await this.$get('/cos/schedule-info/page', { merchantId, current: 1, size: 50 })
        if (data.code !== 0 || !data.data || !Array.isArray(data.data.records)) throw new Error('Trips unavailable')
        const previous = this.selectedCode
        this.trips = data.data.records.slice().sort((left, right) => orderOfPhase[left.phase] - orderOfPhase[right.phase])
        this.total = Number(data.data.total)
        if (!this.loaded) {
          this.selectLinkedTrip(this.$route.query.trip)
        } else if (previous && !this.trips.some(trip => trip.scheduleCode === previous)) {
          this.selectLinkedTrip(previous)
        } else {
          this.keepVisible(previous)
        }
        this.loaded = true
        if (previous && previous === this.selectedCode) this.loadDetail()
      } catch (error) {
        this.error = '暂时无法读取车次，请刷新后重试。'
      } finally {
        this.loading = false
      }
    },
    async loadDetail () {
      const request = ++this.detailRequest
      this.detail = null
      this.detailError = ''
      this.detailLoading = !!this.selectedCode
      if (!this.selectedCode) return
      try {
        const { data } = await this.$get('/cos/schedule-info/querySchedule', { scheduleCode: this.selectedCode })
        if (data.code !== 0 || !Array.isArray(data.schedule)) throw new Error('Trip unavailable')
        if (request === this.detailRequest) this.detail = data
      } catch (error) {
        if (request === this.detailRequest) this.detailError = '暂时无法读取这个车次的停靠明细。'
      } finally {
        if (request === this.detailRequest) this.detailLoading = false
      }
    }
  }
}
</script>
