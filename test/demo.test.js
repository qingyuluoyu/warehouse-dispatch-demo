import assert from 'node:assert/strict'
import test from 'node:test'
import { createDemo } from '../src/demo.js'

const storage = () => {
  const values = new Map([['USER_TOKEN', 'expired-legacy-session']])
  return {
    getItem: key => values.get(key),
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  }
}

test('covers the synthetic trip and receiver records without session state', async () => {
  const demo = createDemo(storage())
  const trips = (await demo.request('merchant', '/cos/schedule-info/page')).data.data.records
  assert.equal(trips.length, 3)
  const active = (await demo.request('merchant', '/cos/schedule-info/querySchedule', { scheduleCode: 'RUN-DEMO-001' })).data
  assert.deepEqual(active.schedule.map(stop => stop.order.code), ['ORD-DEMO-002', 'ORD-DEMO-007'])
  const addresses = (await demo.request('customer', '/cos/address-info/listByUserId/3')).data.data
  assert.equal(addresses.length, 3)
})

test('dispatch persists across visits, cannot be rebound, and can be reset', async () => {
  const local = storage()
  const demo = createDemo(local)
  const path = '/cos/schedule-info/orderBindSchedule'
  assert.equal((await demo.request('customer', path, { orderId: 6, vehicleId: 2 })).data.code, 1)
  assert.equal((await demo.request('merchant', path, { orderId: 7, vehicleId: 2 })).data.code, 1)
  assert.equal((await demo.request('merchant', path, { orderId: 6, vehicleId: 2 })).data.data, true)
  assert.equal((await demo.request('merchant', path, { orderId: 6, vehicleId: 1 })).data.code, 1)

  const reloaded = createDemo(local)
  const order = (await reloaded.request('customer', '/cos/order-info/6')).data.order
  assert.equal(order.status, '2')
  assert.equal(order.scheduleCode, 'SCH-DEMO-002')
  const trip = (await reloaded.request('merchant', '/cos/schedule-info/querySchedule', { scheduleCode: order.scheduleCode })).data
  assert.deepEqual(trip.schedule.map(stop => stop.order.code), [order.code])

  reloaded.reset()
  assert.equal((await reloaded.request('customer', '/cos/order-info/6')).data.order.status, '1')
  assert.equal(local.getItem('USER_TOKEN'), 'expired-legacy-session')
})

test('a browser without usable storage can still switch roles and run the demo', async () => {
  const demo = createDemo({
    getItem() { throw new Error('Storage disabled') },
    setItem() { throw new Error('Storage disabled') },
    removeItem() { throw new Error('Storage disabled') }
  })
  assert.equal((await demo.request('merchant', '/cos/schedule-info/orderBindSchedule', { orderId: 1, vehicleId: 1 })).data.code, 0)
  assert.equal((await demo.request('customer', '/cos/order-info/1')).data.order.status, '2')
})
