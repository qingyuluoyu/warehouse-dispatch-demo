export function tripIsComplete (trip) {
  return Number(trip.orderCount) > 0 && Number(trip.overOrderCount) >= Number(trip.orderCount)
}

export function tripDistance (metres) {
  if (metres == null || !Number.isFinite(Number(metres))) return '暂无里程'
  return (Number(metres) / 1000).toLocaleString('zh-CN', { maximumFractionDigits: 1 }) + ' 公里'
}
