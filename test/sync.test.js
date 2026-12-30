import assert from 'node:assert/strict'
import test from 'node:test'
import { sampleCsv } from '../src/csv.js'
import { createSyncHandler } from '../sync/handler.js'
import { localDatabase } from '../sync/preview.mjs'

const base = 'https://sync.test'
const origin = 'https://qingyuluoyu.github.io'
const dispatchPath = '/cos/schedule-info/orderBindSchedule'

async function setup(t) {
  const DB = await localDatabase()
  t.after(() => DB.close())
  const handler = createSyncHandler()
  const send = (path, { token, body, requestOrigin = origin, method = body ? 'POST' : 'GET' } = {}) =>
    handler(new Request(base + '/api/' + path, {
      method, headers: { Origin: requestOrigin, ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body && JSON.stringify(body)
    }), { DB })
  const start = async () => {
    const response = await send('demo/sessions', { body: {} })
    assert.equal(response.status, 201)
    return response.json()
  }
  const rpc = async (token, path, params = {}) => {
    const response = await send('demo/request', { token, body: { path, params } })
    return { status: response.status, ...await response.json() }
  }
  return { DB, send, start, rpc }
}

test('devices receive the same dispatch and exception lifecycle, with roles restricted to their operations', async t => {
  const { send, start, rpc } = await setup(t)
  const { token: merchant, invites: { customer, driver } } = await start()
  const connected = await (await send('demo/session?info', { token: driver })).json()
  assert.equal(connected.role, 'driver')
  assert.equal(connected.invites, undefined)
  assert.equal((await rpc(customer, dispatchPath, { orderId: 8, vehicleId: 2 })).status, 403)
  assert.equal((await rpc(driver, '/demo/orders/import', { text: sampleCsv })).status, 403)
  const result = await rpc(merchant, '/demo/orders/import', { text: sampleCsv })
  assert.deepEqual(result.data.data.imported, ['PILOT-001', 'PILOT-002'])
  assert.equal(result.revision, 1)

  const assigned = await rpc(merchant, dispatchPath, { orderId: 8, vehicleId: 2 })
  const scheduleCode = assigned.data.data.scheduleCode
  const revision = await (await send('demo/session', { token: driver })).json()
  assert.equal(revision.revision, 2)
  const order = async () => (await rpc(customer, '/cos/order-info/8')).data.order
  assert.equal((await order()).status, 'assigned')
  await rpc(driver, '/demo/trips/depart', { scheduleCode })
  assert.equal((await order()).status, '2')
  await rpc(driver, '/demo/stops/exception', { scheduleCode, orderId: 8, reason: '收货人不在' })
  assert.equal((await order()).status, 'exception')
  const recovered = await rpc(merchant, dispatchPath, { orderId: 8, vehicleId: 3 })
  const newTrip = recovered.data.data.scheduleCode
  assert.notEqual(newTrip, scheduleCode)
  const previous = await rpc(merchant, '/cos/schedule-info/querySchedule', { scheduleCode })
  assert.equal(previous.data.schedule[0].item.status, 'rerouted')
  assert.equal(previous.data.schedule[0].item.reason, '收货人不在')
  await rpc(driver, '/demo/trips/depart', { scheduleCode: newTrip })
  await rpc(driver, '/demo/stops/sign', { scheduleCode: newTrip, orderId: 8 })
  assert.equal((await order()).status, '3')
  assert.equal((await order()).events.at(-1).label, '司机确认签收')
})

test('simultaneous dispatch resolves against the saved revision without dropping another order', async t => {
  const { start, rpc } = await setup(t)
  const { token, invites: { driver } } = await start()
  const [a, b] = await Promise.all([
    rpc(token, dispatchPath, { orderId: 1, vehicleId: 2 }),
    rpc(token, dispatchPath, { orderId: 6, vehicleId: 2 })
  ])
  assert.equal(a.data.code + b.data.code, 0)
  assert.equal(a.data.data.scheduleCode, b.data.data.scheduleCode)
  assert.deepEqual([a.revision, b.revision].sort(), [1, 2])
  const trip = await rpc(driver, '/cos/schedule-info/querySchedule', { scheduleCode: a.data.data.scheduleCode })
  assert.deepEqual(trip.data.schedule.map(stop => stop.order.id).sort(), [1, 6])
  const retry = await rpc(token, dispatchPath, { orderId: 1, vehicleId: 2 })
  assert.equal(retry.revision, 2)
})

test('new rooms are independent, expired invitations fail, and unrelated origins are rejected', async t => {
  const { start, rpc, send, DB } = await setup(t)
  const first = await start()
  const second = await start()
  await rpc(first.token, '/demo/orders/import', { text: sampleCsv })
  assert.equal((await rpc(second.invites.customer, '/cos/order-info/8')).data.code, 1)
  const denied = await send('demo/session', { token: second.token, requestOrigin: 'https://unrelated.example' })
  assert.equal(denied.status, 403)
  assert.equal(denied.headers.has('Access-Control-Allow-Origin'), false)
  await DB.prepare('UPDATE demo_sessions SET expires_at = ? WHERE merchant_token = ?').bind(1, first.token).run()
  assert.equal((await send('demo/session', { token: first.invites.driver })).status, 401)
  assert.equal((await send('demo/session', { token: second.invites.driver })).status, 200)
})
