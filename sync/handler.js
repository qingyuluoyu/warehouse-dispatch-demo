import { initialState } from '../src/fulfillment.js'
import { demoCommand, demoQuery, failure } from '../src/demo-operations.js'

const lifetimeMs = 24 * 60 * 60 * 1000
const maxRooms = 600
const maxPayload = 310_000
const maxState = 400_000
const tokenPattern = /^[a-f0-9]{32}$/
const pagesOrigin = 'https://qingyuluoyu.github.io'
const token = () => crypto.randomUUID().replaceAll('-', '')

function headersFor(request) {
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin', 'Referrer-Policy': 'no-referrer' })
  const origin = request.headers.get('Origin')
  if (origin === pagesOrigin || origin === new URL(request.url).origin) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    headers.set('Access-Control-Max-Age', '600')
  }
  return headers
}

function sessionInfo(row, role) {
  return {
    role, revision: row.revision, expiresAt: row.expires_at,
    ...(role === 'merchant' ? { invites: { driver: row.driver_token, customer: row.customer_token } } : {})
  }
}

async function createSession(db, now) {
  await db.prepare('DELETE FROM demo_sessions WHERE expires_at <= ?').bind(now).run()
  const row = {
    id: token(), merchant_token: token(), driver_token: token(), customer_token: token(),
    expires_at: now + lifetimeMs, revision: 0
  }
  const inserted = await db.prepare(
    'INSERT INTO demo_sessions (id, merchant_token, driver_token, customer_token, expires_at, state_json) ' +
    'SELECT ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM demo_sessions) < ?'
  ).bind(row.id, row.merchant_token, row.driver_token, row.customer_token, row.expires_at,
    JSON.stringify(initialState()), maxRooms).run()
  return inserted.meta.changes ? row : null
}

async function loadSession(db, access, now, includeState) {
  const data = includeState ? ', state_json' : ''
  return db.prepare(
    'SELECT id, merchant_token, driver_token, customer_token, expires_at, revision' + data +
    ' FROM demo_sessions WHERE expires_at > ? AND (merchant_token = ? OR driver_token = ? OR customer_token = ?)'
  ).bind(now, access, access, access).first()
}

class InputError extends Error {}

async function requestBody(request) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json') || !request.body) {
    throw new InputError('请发送 JSON 请求。')
  }
  if (Number(request.headers.get('Content-Length')) > maxPayload) throw new InputError('请求内容过长。')
  const reader = request.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let text = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      bytes += value.length
      if (bytes > maxPayload) {
        await reader.cancel()
        throw new InputError('请求内容过长。')
      }
      text += decoder.decode(value, { stream: true })
    }
    return JSON.parse(text + decoder.decode())
  } catch (error) {
    if (error instanceof InputError) throw error
    throw new InputError('请求内容无法读取。')
  }
}

function roleFor(row, access) {
  if (access === row.merchant_token) return 'merchant'
  return access === row.driver_token ? 'driver' : 'customer'
}

export function createSyncHandler(serveAsset = () => null) {
  return async (request, env) => {
    const url = new URL(request.url)
    const isApi = url.pathname.startsWith('/api/')
    if (!isApi) return serveAsset(url, request) || new Response('Not Found', { status: 404 })
    const headers = headersFor(request)
    const reply = (data, status = 200) => Response.json(data, { status, headers })
    const origin = request.headers.get('Origin')
    if (origin && !headers.has('Access-Control-Allow-Origin')) return reply(failure('该网页不能连接演示服务。'), 403)
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    const now = Date.now()
    try {
      if (url.pathname === '/api/health' && request.method === 'GET') {
        await env.DB.prepare('SELECT id FROM demo_sessions LIMIT 1').first()
        return reply({ version: 1, status: 'ready' })
      }
      if (url.pathname === '/api/demo/sessions' && request.method === 'POST') {
        if (!origin || !request.headers.get('Content-Type')?.startsWith('application/json')) {
          return reply(failure('请从演示网页创建场次。'), 403)
        }
        const row = await createSession(env.DB, now)
        return row
          ? reply({ ...sessionInfo(row, 'merchant'), token: row.merchant_token }, 201)
          : reply(failure('共享演示场次已满，请稍后重试。'), 429)
      }

      const getSession = url.pathname === '/api/demo/session' && request.method === 'GET'
      const rpc = url.pathname === '/api/demo/request' && request.method === 'POST'
      if (!getSession && !rpc) return reply(failure('该操作不存在。'), 404)
      const access = request.headers.get('Authorization')?.slice(7)
      if (!request.headers.get('Authorization')?.startsWith('Bearer ') || !tokenPattern.test(access || '')) {
        return reply(failure('请使用本场演示的邀请链接。'), 401)
      }
      let row = await loadSession(env.DB, access, now, rpc)
      if (!row) return reply(failure('邀请无效或本场演示已结束。'), 401)
      const role = roleFor(row, access)
      if (getSession) {
        return reply(url.searchParams.has('info') ? sessionInfo(row, role) : { revision: row.revision })
      }
      const body = await requestBody(request)
      const { path, params } = body || {}
      if (typeof path !== 'string' || path.length > 100 || !params || typeof params !== 'object' || Array.isArray(params)) {
        return reply(failure('请求参数有误。'), 400)
      }
      const operation = demoCommand(path)
      if (!operation) return reply({ data: demoQuery(JSON.parse(row.state_json), role, path, params), revision: row.revision })
      if (operation.role !== role) return reply(failure('当前身份无权执行该操作。'), 403)
      const at = new Date(now).toISOString()
      for (let attempt = 0; attempt < 4; attempt++) {
        const state = JSON.parse(row.state_json)
        const data = operation.apply(state, params, at)
        if (data.code !== 0) return reply({ data, revision: row.revision })
        const serialized = JSON.stringify(state)
        if (state.orders.length > 100 || new TextEncoder().encode(serialized).length > maxState) {
          return reply(failure('本场演示达到容量上限，请新建一个共享演示。'), 409)
        }
        if (serialized === row.state_json) return reply({ data, revision: row.revision })
        const updated = await env.DB.prepare(
          'UPDATE demo_sessions SET state_json = ?, revision = revision + 1 WHERE id = ? AND revision = ? AND expires_at > ?'
        ).bind(serialized, row.id, row.revision, Date.now()).run()
        if (updated.meta.changes) return reply({ data, revision: row.revision + 1 })
        row = await loadSession(env.DB, access, Date.now(), true)
        if (!row) return reply(failure('本场演示已结束。'), 401)
      }
      return reply(failure('订单刚被另一台设备更新，请核对最新状态后重试。'), 409)
    } catch (error) {
      if (error instanceof InputError) return reply(failure(error.message), 400)
      console.error('Demo sync operation failed', error?.name)
      return reply(failure('同步服务暂时不可用，请稍后重试。'), 503)
    }
  }
}
