<template>
  <div class="workspace-width work-body pilot-body">
    <div class="pilot-grid">
      <section class="workspace-panel pilot-panel" aria-labelledby="input-heading">
        <header class="inspector-head">
          <div><h2 id="input-heading">选择导单来源</h2><p>导入前会预览订单、金额和异常行。</p></div>
          <span class="order-tag tag-pending">模拟导单</span>
        </header>
        <div class="csv-actions">
          <label for="order-csv">UTF-8 CSV 文件</label>
          <input id="order-csv" ref="file" type="file" accept=".csv,text/csv" :disabled="busy" @change="pickFile">
          <button type="button" class="work-secondary" :disabled="busy" @click="read(sampleCsv)">载入示例 CSV</button>
          <a class="work-link" :href="templateUrl" download="pilot-orders.csv">下载模板 <a-icon type="right" /></a>
        </div>
        <div class="pilot-callout">
          <h3>CSV 表头</h3>
          <p class="order-code">订单号,地址编号,商品名称,数量,单价</p>
          <p>同一订单有多种商品时可分行填写。收货点使用 ADDR-DEMO-01、ADDR-DEMO-02、ADDR-DEMO-03。</p>
          <p>相同订单重复导入会跳过。内容冲突会提示具体行。</p>
        </div>
      </section>

      <section class="workspace-panel pilot-panel" aria-labelledby="preview-heading">
        <header class="inspector-head">
          <div><h2 id="preview-heading">导单结果</h2><p>{{ sourceLabel || '等待读取 CSV' }}</p></div>
        </header>
        <p v-if="busy" class="pilot-feedback" role="status">正在处理 CSV…</p>
        <p v-if="error" class="pilot-error" role="alert">{{ error }}</p>
        <div v-if="result" class="pilot-feedback" role="status">
          <strong>已导入 {{ result.imported.length }} 单。</strong>
          <div v-if="result.imported.length" class="pilot-actions">
            <router-link class="work-primary" :to="{ path: '/merchant/order', query: { order: result.imported[0] } }">
              打开首笔订单派车 <a-icon type="arrow-right" />
            </router-link>
            <router-link class="work-link" to="/merchant/order">查看订单队列</router-link>
          </div>
        </div>
        <template v-if="preview">
          <ul class="csv-summary">
            <li v-if="!result"><strong>{{ preview.orders.length }}</strong> 单可导入</li>
            <li><strong>{{ preview.skipped.length }}</strong> 单相同记录跳过</li>
            <li><strong>{{ preview.issues.length }}</strong> 项需核对</li>
          </ul>
          <ul v-if="!result && preview.orders.length" class="csv-preview-list">
            <li v-for="order in preview.orders" :key="order.code">
              <div><strong class="order-code">{{ order.code }}</strong><span>{{ addressName(order.addressId) }}</span></div>
              <span>{{ order.orderItem.length }} 种商品 · {{ total(order) }}</span>
            </li>
          </ul>
          <ul v-if="preview.issues.length" class="csv-issue-list">
            <li v-for="(issue, index) in preview.issues" :key="index">
              <strong>{{ issue.line ? '第 ' + issue.line + ' 行' : '文件' }}</strong>
              {{ issue.message }}
            </li>
          </ul>
          <button v-if="!result && preview.orders.length" type="button" class="work-primary" :disabled="busy" @click="commit">
            确认导入 {{ preview.orders.length }} 单 <a-icon type="arrow-right" />
          </button>
        </template>
        <div v-if="!preview && !busy && !error" class="inspector-empty">可先载入示例 CSV，体验合并商品行和确认导入。</div>
      </section>
    </div>
  </div>
</template>

<script>
import { sampleCsv } from '../../csv.js'
import { addresses } from '../../fixtures.js'
import { formatAmount } from './orders.js'

export default {
  name: 'ImportWorkspace',
  data: () => ({ sourceLabel: '', text: '', preview: null, result: null, busy: false, error: '', sampleCsv }),
  computed: {
    templateUrl () { return 'data:text/csv;charset=utf-8,' + encodeURIComponent('\uFEFF' + sampleCsv) }
  },
  methods: {
    addressName (id) { return addresses.find(item => item.id === id)?.address || '模拟收货点' },
    total (order) {
      return formatAmount(order.orderItem.reduce((sum, item) => sum + item.amount * Math.round(item.unitPrice * 100), 0) / 100)
    },
    async pickFile (event) {
      const file = event.target.files[0]
      if (!file || this.busy) return
      this.resetPreview(file.name)
      try {
        if (file.size > 150000) throw new Error('请选择不超过 150 KB 的 UTF-8 CSV。')
        this.busy = true
        this.text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
        await this.previewText()
      } catch (error) {
        this.error = error instanceof TypeError ? '文件编码无法读取，请另存为 UTF-8 CSV 后重试。' : error.message
      } finally {
        this.busy = false
        event.target.value = ''
      }
    },
    resetPreview (label) {
      this.sourceLabel = label
      this.text = ''
      this.error = ''
      this.preview = null
      this.result = null
    },
    async read (text) {
      if (this.busy) return
      this.resetPreview('PILOT 示例订单')
      this.text = text
      this.busy = true
      try {
        await this.previewText()
      } catch (error) {
        this.error = error.message
      } finally {
        this.busy = false
      }
    },
    async previewText () {
      const { data } = await this.$get('/demo/orders/preview', { text: this.text })
      if (data.code !== 0) throw new Error(data.message)
      this.preview = data.data
    },
    async commit () {
      if (this.busy || !this.preview?.orders.length) return
      this.busy = true
      this.error = ''
      try {
        const { data } = await this.$post('/demo/orders/import', { text: this.text })
        if (data.code !== 0) throw new Error(data.message)
        this.result = data.data
        this.preview = data.data
      } catch (error) {
        this.error = error.message || '导入未完成，请重试。'
      } finally {
        this.busy = false
      }
    }
  }
}
</script>
