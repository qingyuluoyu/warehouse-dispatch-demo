import { addresses } from './fixtures.js'
import { validateCsv } from './csv.js'
import { closeStop, depart, dispatch, listTrips, listVehicles, orderDetail, tripDetail } from './fulfillment.js'
import { importOrders } from './fulfillment.js'

export const demoRoles = {
  merchant: { userId: 2 },
  customer: { userId: 3 },
  driver: { userId: 4 }
}

const success = data => ({ code: 0, data })
export const failure = message => ({ code: 1, message })

const commands = {
  '/cos/schedule-info/orderBindSchedule': { role: 'merchant', apply: dispatch },
  '/demo/orders/import': {
    role: 'merchant',
    apply(state, { text }, at) {
      return importOrders(state, text, at)
    }
  },
  '/demo/trips/depart': { role: 'driver', apply: depart },
  '/demo/stops/sign': { role: 'driver', apply: (state, options, at) => closeStop(state, options, at, false) },
  '/demo/stops/exception': { role: 'driver', apply: (state, options, at) => closeStop(state, options, at, true) }
}

export function demoCommand(path) {
  return Object.hasOwn(commands, path) ? commands[path] : null
}

export function demoQuery(state, role, path, options) {
  if (path === '/demo/orders/preview') {
    return role === 'merchant' ? success(validateCsv(options.text, state.orders)) : failure('请切换到商家身份。')
  }
  if (path === '/cos/order-info/page' && role !== 'driver') {
    const records = state.orders.slice().sort((a, b) => b.createDate.localeCompare(a.createDate) || b.id - a.id)
    return success({ records, total: records.length })
  }
  if (path.startsWith('/cos/order-info/') && role !== 'driver') {
    const order = state.orders.find(item => item.id === Number(path.split('/').pop()))
    return order ? { code: 0, ...orderDetail(order) } : failure('该订单已不存在。')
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
    return tripDetail(state, options.scheduleCode)
  }
  return failure('暂时无法读取该记录。')
}
