import { addresses, orders, stops, vehicles, warehouse } from './fixtures.js'

export const demoRoles = {
  merchant: { userId: 2 },
  customer: { userId: 3 }
}

const prefix = 'warehouse-dispatch-demo:v1:'
const distanceTo = { 1: 5400, 2: 5800, 3: 7200 }
const keyFor = id => prefix + id
const success = data => ({ data: { code: 0, data } })
const failure = () => ({ data: { code: 1, data: null } })

export function isDemoStorageKey(key) {
  return key === null || (typeof key === 'string' && key.startsWith(prefix))
}

export function createDemo(storage, locks) {
  const memory = new Map()
  let persistent = Boolean(storage)

  function readAssignment(orderId) {
    try {
      const raw = persistent ? storage.getItem(keyFor(orderId)) : memory.get(orderId)
      const record = raw ? JSON.parse(raw) : null
      return record && vehicles.some(vehicle => vehicle.id === record.vehicleId) &&
        Number.isFinite(record.assignedAt) ? record : null
    } catch {
      return null
    }
  }

  function saveAssignment(orderId, record) {
    const raw = JSON.stringify(record)
    memory.set(orderId, raw)
    if (persistent) {
      try {
        storage.setItem(keyFor(orderId), raw)
      } catch {
        persistent = false
      }
    }
  }

  function scheduleFor(vehicle) {
    return vehicle.scheduleCode || 'SCH-DEMO-' + String(vehicle.id).padStart(3, '0')
  }

  function snapshot() {
    const assignedOrders = orders
      .filter(order => order.status === '1')
      .map(order => ({ order, assignment: readAssignment(order.id) }))
      .filter(item => item.assignment)
      .sort((left, right) => left.assignment.assignedAt - right.assignment.assignedAt || left.order.id - right.order.id)

    const currentStops = stops.concat(assignedOrders.map(({ order, assignment }) => {
      const vehicle = vehicles.find(item => item.id === assignment.vehicleId)
      return { orderId: order.id, vehicleId: vehicle.id, scheduleCode: scheduleFor(vehicle), distance: distanceTo[order.addressId] }
    }))
    const byOrder = new Map(currentStops.map(stop => [stop.orderId, stop]))
    const currentOrders = orders.map(order => {
      const stop = byOrder.get(order.id)
      return { ...order, status: stop && order.status === '1' ? '2' : order.status, scheduleCode: stop ? stop.scheduleCode : null }
    })
    const activeVehicles = vehicles.map(vehicle => {
      const active = currentStops.find(stop => stop.vehicleId === vehicle.id &&
        currentOrders.some(order => order.id === stop.orderId && order.status === '2'))
      return { ...vehicle, scheduleCode: active ? active.scheduleCode : null }
    })
    return { orders: currentOrders, stops: currentStops, vehicles: activeVehicles }
  }

  function detail(order) {
    const { orderItem, ...summary } = order
    return { order: summary, orderItem, address: addresses.find(item => item.id === order.addressId) }
  }

  function tripRecords(snapshot) {
    const trips = new Map()
    for (const stop of snapshot.stops) {
      const order = snapshot.orders.find(item => item.id === stop.orderId)
      const vehicle = snapshot.vehicles.find(item => item.id === stop.vehicleId)
      if (!trips.has(stop.scheduleCode)) {
        trips.set(stop.scheduleCode, {
          ...vehicle, scheduleCode: stop.scheduleCode, totalDistance: 0, orderCount: 0, overOrderCount: 0
        })
      }
      const trip = trips.get(stop.scheduleCode)
      trip.totalDistance += stop.distance
      trip.orderCount++
      if (order.status === '3') trip.overOrderCount++
    }
    return [...trips.values()].sort((left, right) => right.scheduleCode.localeCompare(left.scheduleCode))
  }

  function beginDispatch(orderId, vehicleId) {
    const order = orders.find(item => item.id === Number(orderId))
    const vehicle = vehicles.find(item => item.id === Number(vehicleId))
    if (!order || !vehicle || order.status !== '1') return failure()
    const assign = () => {
      const existing = readAssignment(order.id)
      if (existing) return existing.vehicleId === vehicle.id ? success(true) : failure()
      saveAssignment(order.id, { vehicleId: vehicle.id, assignedAt: Date.now() })
      return success(true)
    }
    return locks ? locks.request(keyFor(order.id), assign) : assign()
  }

  async function request(role, path, options = {}) {
    if (!demoRoles[role]) return failure()
    if (path === '/cos/schedule-info/orderBindSchedule') {
      return role === 'merchant' ? beginDispatch(options.orderId, options.vehicleId) : failure()
    }

    const current = snapshot()
    if (path === '/cos/order-info/page') {
      const sorted = current.orders.slice().sort((a, b) => b.createDate.localeCompare(a.createDate))
      return success({ records: sorted, total: sorted.length })
    }
    if (path.startsWith('/cos/order-info/')) {
      const id = Number(path.split('/').pop())
      const order = current.orders.find(item => item.id === id)
      return order ? { data: { code: 0, ...detail(order) } } : failure()
    }
    if (role === 'customer' && path === '/cos/address-info/listByUserId/' + demoRoles.customer.userId) {
      return success(addresses)
    }
    if (role === 'merchant' && path === '/cos/vehicle-info/selectVehicleByMerchant/' + demoRoles.merchant.userId) {
      return success(current.vehicles)
    }
    if (role === 'merchant' && path === '/cos/schedule-info/page') {
      const trips = tripRecords(current)
      return success({ records: trips, total: trips.length })
    }
    if (role === 'merchant' && path === '/cos/schedule-info/querySchedule') {
      const selected = current.stops.filter(stop => stop.scheduleCode === options.scheduleCode)
      if (!selected.length) return failure()
      const vehicle = current.vehicles.find(item => item.id === selected[0].vehicleId)
      const schedule = selected.map((stop, index) => {
        const order = current.orders.find(item => item.id === stop.orderId)
        return { ...detail(order), item: { id: order.id, indexNo: index + 1, status: order.status === '3' ? '1' : '0' } }
      })
      return { data: { code: 0, vehicle, merchant: warehouse, schedule } }
    }

    return failure()
  }

  function reset() {
    memory.clear()
    if (!storage) return
    try {
      for (const order of orders) storage.removeItem(keyFor(order.id))
    } catch {
      persistent = false
    }
  }

  return { request, reset }
}
