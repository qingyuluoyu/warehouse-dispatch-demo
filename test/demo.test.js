import assert from 'node:assert/strict'
import test from 'node:test'
import { createDemo } from '../src/demo.js'
import { sampleCsv, validateCsv } from '../src/csv.js'

function storage() {
  const values = new Map([['USER_TOKEN', 'expired-legacy-session']])
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  }
}

const dispatchPath = '/cos/schedule-info/orderBindSchedule'
const detail = async (demo, id) => (await demo.request('customer', '/cos/order-info/' + id)).data.order
const command = async (demo, role, path, params) => (await demo.request(role, path, params)).data

test('demo fixtures and earlier browser assignments remain readable', async () => {
  const local = storage()
  local.setItem('warehouse-dispatch-demo:v1:6', JSON.stringify({ vehicleId: 2, assignedAt: 1798551000000 }))
  const demo = createDemo(local)
  assert.equal((await detail(demo, 6)).scheduleCode, 'SCH-DEMO-002')
  assert.equal((await detail(demo, 6)).status, '2')
  const active = await command(demo, 'merchant', '/cos/schedule-info/querySchedule', { scheduleCode: 'RUN-DEMO-001' })
  assert.deepEqual(active.schedule.map(stop => stop.order.code), ['ORD-DEMO-002', 'ORD-DEMO-007'])
})

test('CSV groups lines, handles UTF-8 BOM and quotes, and rejects a partly invalid order', () => {
  const csv = '\uFEFF订单号,地址编号,商品名称,数量,单价\r\n' +
    'P-01,ADDR-DEMO-01,"状态,完好",2,1.20\r\nP-01,ADDR-DEMO-01,周转袋,1,2.00\r\n' +
    'P-02,ADDR-DEMO-03,周转箱,1,5\r\nP-02,ADDR-DEMO-02,周转袋,0,5'
  const preview = validateCsv(csv, [])
  assert.deepEqual(preview.orders.map(order => order.code), ['P-01'])
  assert.equal(preview.orders[0].orderItem[0].dishesName, '状态,完好')
  assert.equal(preview.orders[0].orderItem.length, 2)
  assert.equal(preview.issues[0].line, 5)
  assert.equal(validateCsv(csv + '\nP-03,ADDR-DEMO-01,"引号未闭合', []).orders.length, 0)
})

test('multiple roles can import, assign, depart, sign and reset one browser state', async () => {
  const local = storage()
  const demo = createDemo(local)
  const imported = await command(demo, 'merchant', '/demo/orders/import', { text: sampleCsv })
  assert.deepEqual(imported.data.imported, ['PILOT-001', 'PILOT-002'])
  const duplicate = await command(demo, 'merchant', '/demo/orders/import', { text: sampleCsv })
  assert.deepEqual(duplicate.data.imported, [])
  assert.deepEqual(duplicate.data.skipped, ['PILOT-001', 'PILOT-002'])
  const conflict = await command(demo, 'merchant', '/demo/orders/import', { text: sampleCsv.replace('3,36.00', '4,36.00') })
  assert.equal(conflict.data.issues[0].code, 'PILOT-001')
  assert.equal((await detail(demo, 8)).afterOrderPrice, 132)

  assert.equal((await command(demo, 'customer', dispatchPath, { orderId: 8, vehicleId: 2 })).code, 1)
  const assignment = await command(demo, 'merchant', dispatchPath, { orderId: 8, vehicleId: 2 })
  const scheduleCode = assignment.data.scheduleCode
  assert.equal((await detail(demo, 8)).status, 'assigned')
  assert.equal((await command(demo, 'merchant', dispatchPath, { orderId: 8, vehicleId: 3 })).code, 1)
  assert.equal((await command(demo, 'merchant', dispatchPath, { orderId: 8, vehicleId: 2 })).data.scheduleCode, scheduleCode)
  assert.equal((await command(demo, 'driver', '/demo/stops/sign', { scheduleCode, orderId: 8 })).code, 1)
  assert.equal((await command(demo, 'driver', '/demo/trips/depart', { scheduleCode })).code, 0)
  assert.equal((await detail(demo, 8)).status, '2')
  assert.equal((await command(demo, 'driver', '/demo/stops/sign', { scheduleCode, orderId: 8 })).code, 0)
  assert.equal((await detail(createDemo(local), 8)).status, '3')
  assert.deepEqual((await detail(demo, 8)).events.map(item => item.label), ['订单已导入', '商家已派车', '司机已发车', '司机确认签收'])

  await demo.reset()
  assert.equal((await demo.request('customer', '/cos/order-info/8')).data.code, 1)
  assert.equal(local.getItem('USER_TOKEN'), 'expired-legacy-session')
})

test('an exception can be reassigned and sent again without rewriting the old stop', async () => {
  const demo = createDemo(storage())
  let res = await command(demo, 'merchant', dispatchPath, { orderId: 6, vehicleId: 1 })
  assert.equal((await command(demo, 'driver', '/demo/trips/depart', res.data)).code, 1)
  assert.equal((await detail(demo, 6)).status, 'assigned')

  res = await command(demo, 'merchant', dispatchPath, { orderId: 1, vehicleId: 2 })
  const old = res.data.scheduleCode
  await command(demo, 'driver', '/demo/trips/depart', { scheduleCode: old })
  assert.equal((await command(demo, 'driver', '/demo/stops/exception', { scheduleCode: old, orderId: 1 })).code, 1)
  assert.equal((await command(demo, 'driver', '/demo/stops/exception', { scheduleCode: old, orderId: 1, reason: '收货人不在' })).code, 0)
  assert.equal((await detail(demo, 1)).status, 'exception')
  assert.equal((await command(demo, 'merchant', dispatchPath, { orderId: 1, vehicleId: 2 })).code, 1)

  res = await command(demo, 'merchant', dispatchPath, { orderId: 1, vehicleId: 3 })
  const current = res.data.scheduleCode
  assert.notEqual(old, current)
  assert.equal((await detail(demo, 1)).status, 'assigned')
  const past = await command(demo, 'merchant', '/cos/schedule-info/querySchedule', { scheduleCode: old })
  assert.equal(past.schedule[0].item.status, 'rerouted')
  assert.equal(past.schedule[0].item.reason, '收货人不在')
  assert.equal((await command(demo, 'driver', '/demo/stops/sign', { orderId: 1, scheduleCode: old })).code, 1)
  await command(demo, 'driver', '/demo/trips/depart', { scheduleCode: current })
  await command(demo, 'driver', '/demo/stops/sign', { orderId: 1, scheduleCode: current })
  const completed = await detail(demo, 1)
  assert.equal(completed.status, '3')
  assert.deepEqual(completed.events.slice(-4).map(item => item.label), ['司机上报异常', '商家已改派', '司机已发车', '司机确认签收'])
})

test('a browser without usable storage can still operate within the current page', async () => {
  const demo = createDemo({
    getItem() { throw new Error('Storage disabled') },
    setItem() { throw new Error('Storage disabled') }
  })
  assert.equal((await command(demo, 'merchant', dispatchPath, { orderId: 1, vehicleId: 1 })).code, 0)
  assert.equal((await detail(demo, 1)).status, 'assigned')
})
