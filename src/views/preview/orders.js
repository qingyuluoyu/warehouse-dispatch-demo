const statusByCode = {
  '-3': { label: '已退货', tone: 'neutral', group: 'other' },
  '-2': { label: '退货中', tone: 'neutral', group: 'other' },
  '-1': { label: '等待审核', tone: 'neutral', group: 'other' },
  '0': { label: '未支付', tone: 'neutral', group: 'other' },
  '1': { label: '已支付', tone: 'neutral', group: 'other' },
  '2': { label: '配送中', tone: 'travel', group: 'transit' },
  '3': { label: '已收货', tone: 'complete', group: 'delivered' }
}

export function canDispatch (order) {
  return Boolean(order && String(order.type) === '1' && String(order.status) === '1' && order.addressId != null && !order.scheduleCode)
}

export function orderStatus (order, merchant) {
  if (canDispatch(order)) {
    return { label: merchant ? '待派车' : '等待派车', tone: 'pending', group: 'pending' }
  }
  return statusByCode[String(order.status)] || { label: '待确认', tone: 'neutral', group: 'other' }
}

export function orderTitle (order) {
  return (order.content || '')
    .replace(/^(样例|模拟)[：:]\s*/, '')
    .replace(/[，,\s]*(等待分配车辆|等待配送|已加入车次|已签收)$/, '')
    .trim() || '配送订单'
}

export function formatTime (time) {
  if (!time) return ''
  return String(time).replace('T', ' ').slice(0, 16)
}

export function formatAmount (amount) {
  if (amount === null || amount === undefined || !Number.isFinite(Number(amount))) return '暂无'
  return Number(amount).toLocaleString('zh-CN', { style: 'currency', currency: 'CNY' })
}
