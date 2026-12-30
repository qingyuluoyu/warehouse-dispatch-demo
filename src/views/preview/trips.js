export function tripLabel (phase) {
  return { planned: '待发车', active: '配送中', complete: '已完成', exception: '结束 · 含异常' }[phase] || '待确认'
}

export function tripTone (phase) {
  return { planned: 'pending', active: 'travel', complete: 'complete', exception: 'issue' }[phase] || 'neutral'
}

export function stopLabel (status) {
  return { assigned: '待发车', 2: '配送中', 3: '已签收', exception: '待改派', rerouted: '已改派' }[status] || '待确认'
}

export function stopTone (status) {
  return { assigned: 'pending', 2: 'travel', 3: 'complete', exception: 'issue', rerouted: 'neutral' }[status] || 'neutral'
}

export function tripDistance (metres) {
  if (metres == null || !Number.isFinite(Number(metres))) return '暂无里程'
  return (Number(metres) / 1000).toLocaleString('zh-CN', { maximumFractionDigits: 1 }) + ' 公里'
}
