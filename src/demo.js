import { addresses, orders } from './fixtures.js'
import { validateCsv } from './csv.js'
import { closeStop, depart, dispatch, importOrders, initialState, listTrips, listVehicles, orderDetail, tripDetail } from './fulfillment.js'

export const demoRoles = {
  merchant: { userId: 2 },
  customer: { userId: 3 },
  driver: { userId: 4 }
}

const legacyPrefix = 'warehouse-dispatch-demo:v1:'
const storageKey = 'warehouse-dispatch-demo:v2:state'
const success = data => ({ data: { code: 0, data } })
const failure = message => ({ data: { code: 1, message } })

export function isDemoStorageKey(key) {
  return key === null || key === storageKey || (typeof key === 'string' && key.startsWith(legacyPrefix))
}

export function createDemo(storage, locks) {
  let memory = initialState()
  let persistent = Boolean(storage)

  function readState() {
    if (persistent) {
      try {
        const raw = storage.getItem(storageKey)
        if (raw) {
          const saved = JSON.parse(raw)
          if (saved?.version === 2 && Array.isArray(saved.orders) && Array.isArray(saved.trips) &&
            Number.isInteger(saved.nextOrderId) && Number.isInteger(saved.nextTripId)) memory = saved
        } else {
          const legacy = []
          for (const order of orders) {
            try {
              const record = JSON.parse(storage.getItem(legacyPrefix + order.id))
              if (record) legacy.push({ orderId: order.id, ...record })
            } catch { /* Ignore unreadable older demo entries. */ }
          }
          memory = initialState(legacy)
        }
      } catch {
        persistent = false
      }
    }
    return structuredClone(memory)
  }

  function saveState(state) {
    memory = state
    if (persistent) {
      try {
        storage.setItem(storageKey, JSON.stringify(state))
      } catch {
        persistent = false
      }
    }
  }

  function serial(action) {
    return locks?.request ? locks.request(storageKey, action) : action()
  }

  function change(action) {
    return serial(() => {
      const state = readState()
      const result = action(state, new Date().toISOString())
      if (result.code === 0) saveState(state)
      return { data: result }
    })
  }

  async function request(role, path, options = {}) {
    if (!Object.hasOwn(demoRoles, role)) return failure('当前身份不可用。')

    if (path === '/cos/schedule-info/orderBindSchedule') {
      return role === 'merchant' ? change((state, at) => dispatch(state, options, at)) : failure('请切换到商家身份。')
    }
    if (path === '/demo/orders/import') {
      return role === 'merchant' ? change((state, at) => importOrders(state, options.text, at)) : failure('请切换到商家身份。')
    }
    if (path === '/demo/trips/depart') {
      return role === 'driver' ? change((state, at) => depart(state, options, at)) : failure('请切换到司机身份。')
    }
    if (path === '/demo/stops/sign' || path === '/demo/stops/exception') {
      return role === 'driver'
        ? change((state, at) => closeStop(state, options, at, path.endsWith('/exception')))
        : failure('请切换到司机身份。')
    }

    const state = readState()
    if (path === '/demo/orders/preview') {
      return role === 'merchant' ? success(validateCsv(options.text, state.orders)) : failure('请切换到商家身份。')
    }
    if (path === '/cos/order-info/page' && role !== 'driver') {
      const records = state.orders.sort((a, b) => b.createDate.localeCompare(a.createDate) || b.id - a.id)
      return success({ records, total: records.length })
    }
    if (path.startsWith('/cos/order-info/') && role !== 'driver') {
      const order = state.orders.find(item => item.id === Number(path.split('/').pop()))
      return order ? { data: { code: 0, ...orderDetail(order) } } : failure('该订单已不存在。')
    }
    if (role === 'customer' && path === '/cos/address-info/listByUserId/' + demoRoles.customer.userId) {
      return success(addresses)
    }
    if (role === 'merchant' && path === '/cos/vehicle-info/selectVehicleByMerchant/' + demoRoles.merchant.userId) {
      return success(listVehicles(state))
    }
    if (role !== 'customer' && path === '/cos/schedule-info/page') {
      const records = listTrips(state)
      return success({ records, total: records.length })
    }
    if (role !== 'customer' && path === '/cos/schedule-info/querySchedule') {
      return { data: tripDetail(state, options.scheduleCode) }
    }
    return failure('暂时无法读取该记录。')
  }

  function reset() {
    return serial(() => saveState(initialState()))
  }

  return { request, reset }
}
