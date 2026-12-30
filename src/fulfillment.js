import { addresses, orders, stops, vehicles, warehouse } from './fixtures.js'
import { validateCsv } from './csv.js'

export const exceptionReasons = ['收货人不在', '收货地址有误', '货物异常', '车辆故障']

const distanceTo = { 1: 5400, 2: 5800, 3: 7200 }
const event = (label, summary, at) => ({ label, summary, at })

export function initialState(legacy = []) {
  const state = {
    version: 2,
    nextOrderId: orders.length + 1,
    nextTripId: 101,
    orders: orders.map(order => ({
      ...order, scheduleCode: null, issue: null,
      events: [event('订单已导入', '模拟仓配订单', order.createDate)]
    })),
    trips: []
  }
  const originalTrips = new Map()
  for (const stop of stops) {
    const order = state.orders.find(item => item.id === stop.orderId)
    if (!originalTrips.has(stop.scheduleCode)) {
      originalTrips.set(stop.scheduleCode, {
        scheduleCode: stop.scheduleCode,
        vehicleId: stop.vehicleId,
        departedAt: order.id === 2 ? '2026-12-29 20:32' : order.createDate,
        stops: []
      })
    }
    const trip = originalTrips.get(stop.scheduleCode)
    order.scheduleCode = trip.scheduleCode
    order.events.push(event('司机已发车', trip.scheduleCode, trip.departedAt))
    if (order.serviceDate) order.events.push(event('已签收', '模拟签收记录', order.serviceDate))
    trip.stops.push({ orderId: order.id, distance: stop.distance, status: order.status })
  }
  state.trips = [...originalTrips.values()]

  for (const assignment of legacy) {
    const order = state.orders.find(item => item.id === assignment.orderId && item.status === '1')
    const vehicle = vehicles.find(item => item.id === assignment.vehicleId)
    if (!order || !vehicle) continue
    const scheduleCode = vehicle.scheduleCode || 'SCH-DEMO-' + String(vehicle.id).padStart(3, '0')
    const date = new Date(assignment.assignedAt)
    const at = Number.isFinite(date.getTime()) ? date.toISOString() : order.createDate
    let trip = state.trips.find(item => item.scheduleCode === scheduleCode)
    if (!trip) {
      trip = { scheduleCode, vehicleId: vehicle.id, departedAt: at, stops: [] }
      state.trips.push(trip)
    }
    order.status = '2'
    order.scheduleCode = scheduleCode
    order.events.push(event('配送中', '沿用此前演示的派车记录', at))
    trip.stops.push({ orderId: order.id, status: '2', distance: distanceTo[order.addressId] })
  }
  return state
}

const accepted = data => ({ code: 0, data })
const rejected = message => ({ code: 1, message })

export function tripPhase(trip) {
  if (!trip.departedAt) return 'planned'
  if (trip.stops.some(stop => stop.status === '2')) return 'active'
  return trip.stops.every(stop => stop.status === '3') ? 'complete' : 'exception'
}

export function listVehicles(state) {
  return vehicles.map(vehicle => {
    const planned = state.trips.find(trip => trip.vehicleId === vehicle.id && tripPhase(trip) === 'planned')
    const active = state.trips.find(trip => trip.vehicleId === vehicle.id && tripPhase(trip) === 'active')
    return { ...vehicle, scheduleCode: planned?.scheduleCode || null, activeScheduleCode: active?.scheduleCode || null }
  })
}

export function orderDetail(order) {
  const { orderItem, ...summary } = order
  return { order: summary, orderItem, address: addresses.find(item => item.id === order.addressId) }
}

export function listTrips(state) {
  return state.trips.map(trip => {
    const vehicle = vehicles.find(item => item.id === trip.vehicleId)
    return {
      ...vehicle,
      phase: tripPhase(trip),
      scheduleCode: trip.scheduleCode,
      departedAt: trip.departedAt,
      totalDistance: trip.stops.reduce((sum, item) => sum + item.distance, 0),
      orderCount: trip.stops.length,
      overOrderCount: trip.stops.filter(item => item.status === '3').length
    }
  }).reverse()
}

export function tripDetail(state, code) {
  const trip = state.trips.find(item => item.scheduleCode === code)
  if (!trip) return rejected('该车次已不存在。')
  const schedule = trip.stops.map((stop, index) => ({
    ...orderDetail(state.orders.find(order => order.id === stop.orderId)),
    item: { ...stop, id: stop.orderId, indexNo: index + 1 }
  }))
  const vehicle = vehicles.find(item => item.id === trip.vehicleId)
  return { code: 0, vehicle, merchant: warehouse, schedule, phase: tripPhase(trip), departedAt: trip.departedAt }
}

export function importOrders(state, text, at) {
  const preview = validateCsv(text, state.orders)
  if (!preview.orders.length) return accepted({ ...preview, imported: [] })
  const imported = preview.orders.map(source => {
    const id = state.nextOrderId++
    const orderItem = source.orderItem.map((item, index) => ({ ...item, id: String(id) + ':' + index }))
    const cents = orderItem.reduce((sum, item) => sum + item.amount * Math.round(item.unitPrice * 100), 0)
    return {
      id, code: source.code, addressId: source.addressId, status: '1', type: '1', createDate: at,
      scheduleCode: null, serviceDate: null, issue: null, orderItem, afterOrderPrice: cents / 100,
      content: orderItem.map(item => item.amount + ' 件' + item.dishesName).join('、'),
      events: [event('订单已导入', '商家从 CSV 导入', at)]
    }
  })
  state.orders.push(...imported)
  return accepted({ ...preview, imported: imported.map(order => order.code) })
}

export function dispatch(state, { orderId, vehicleId }, at) {
  const order = state.orders.find(item => item.id === Number(orderId))
  const vehicle = vehicles.find(item => item.id === Number(vehicleId))
  if (!order || !vehicle) return rejected('订单或车辆已不存在。')

  const previous = state.trips.find(trip => trip.scheduleCode === order.scheduleCode)
  if (order.status === 'assigned' && previous?.vehicleId === vehicle.id) {
    return accepted({ scheduleCode: previous.scheduleCode })
  }

  const retry = order.status === 'exception'
  if (order.status !== '1' && !retry) return rejected('该订单的状态已变化，请刷新后再操作。')
  if (retry && previous?.vehicleId === vehicle.id) return rejected('异常改派请选择另一辆车。')

  let trip = state.trips.find(item => item.vehicleId === vehicle.id && !item.departedAt)
  if (!trip) {
    trip = { scheduleCode: 'SCH-DEMO-' + state.nextTripId++, vehicleId: vehicle.id, departedAt: null, stops: [] }
    state.trips.push(trip)
  }
  if (retry) {
    const failedStop = previous?.stops.find(stop => stop.orderId === order.id)
    if (failedStop) failedStop.status = 'rerouted'
  }
  order.status = 'assigned'
  order.scheduleCode = trip.scheduleCode
  order.events.push(event(retry ? '商家已改派' : '商家已派车', vehicle.vehicleNumber + ' · ' + trip.scheduleCode, at))
  trip.stops.push({ orderId: order.id, status: 'assigned', distance: distanceTo[order.addressId] })
  return accepted({ scheduleCode: trip.scheduleCode })
}

export function depart(state, { scheduleCode }, at) {
  const trip = state.trips.find(item => item.scheduleCode === scheduleCode)
  if (!trip) return rejected('该车次已不存在。')
  if (trip.departedAt) return accepted({ scheduleCode })
  if (state.trips.some(item => item.vehicleId === trip.vehicleId && tripPhase(item) === 'active')) {
    return rejected('这辆车还有在途车次，处理完当前车次后方可发车。')
  }
  trip.departedAt = at
  for (const stop of trip.stops) {
    const order = state.orders.find(item => item.id === stop.orderId)
    stop.status = order.status = '2'
    order.events.push(event('司机已发车', trip.scheduleCode, at))
  }
  return accepted({ scheduleCode })
}

export function closeStop(state, { scheduleCode, orderId, reason }, at, failed) {
  const trip = state.trips.find(item => item.scheduleCode === scheduleCode)
  const order = state.orders.find(item => item.id === Number(orderId))
  const stop = trip?.stops.find(item => item.orderId === Number(orderId))
  if (!stop || !order || order.scheduleCode !== scheduleCode) return rejected('该订单已不在此车次，请刷新后再处理。')
  const next = failed ? 'exception' : '3'
  if (stop.status === next) return accepted({ orderCode: order.code })
  if (stop.status !== '2' || !trip.departedAt) return rejected('只有配送中的订单可以签收或上报异常。')
  if (failed && !exceptionReasons.includes(reason)) return rejected('请选择一个异常原因。')

  stop.status = order.status = next
  if (failed) {
    stop.reason = reason
    order.issue = { reason, at, vehicleId: trip.vehicleId }
  } else {
    order.serviceDate = at
  }
  order.events.push(event(failed ? '司机上报异常' : '司机确认签收', failed ? reason : scheduleCode, at))
  return accepted({ orderCode: order.code })
}
