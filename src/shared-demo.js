import { demoRoles } from './demo-operations.js'

const storageKey = 'warehouse-dispatch-demo:shared-access'
const accessPattern = /^[a-f0-9]{32}$/
const refreshMs = 2200
const apiOrigin = import.meta.env.VITE_DEMO_SYNC_ORIGIN || 'https://warehouse-dispatch-sync.workspace-554317.chatgpt.site'
export const rolePaths = { merchant: '/merchant/order', driver: '/driver/trips', customer: '/user/order' }

function restoreAccess() {
  try {
    const access = JSON.parse(window.sessionStorage.getItem(storageKey))
    return accessPattern.test(access?.token || '') && Object.hasOwn(demoRoles, access?.role) ? access : null
  } catch { return null }
}

export function createSharedDemo(observable, updated) {
  const state = observable({ access: restoreAccess(), status: '', error: '' })
  let revision = state.access?.revision ?? -1
  let polling = false
  let timeout

  function setAccess(access) {
    state.access = access
    revision = access?.revision ?? -1
    state.error = ''
    state.status = access ? 'online' : ''
    try {
      if (access) window.sessionStorage.setItem(storageKey, JSON.stringify(access))
      else window.sessionStorage.removeItem(storageKey)
    } catch { /* Keep this tab usable even without session storage. */ }
    clearTimeout(timeout)
    if (access && !polling) timeout = setTimeout(poll, 0)
  }

  async function call(path, { token, body } = {}) {
    const headers = {}
    if (token) headers.Authorization = 'Bearer ' + token
    if (body) headers['Content-Type'] = 'application/json'
    const response = await fetch(apiOrigin + '/api/demo/' + path, {
      method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(6500)
    })
    const data = await response.json()
    if (!response.ok) {
      const error = new Error(data.message || '同步服务暂时不可用。')
      error.status = response.status
      throw error
    }
    return data
  }

  async function start() {
    setAccess(await call('sessions', { body: {} }))
    return state.access.role
  }

  async function join(token) {
    if (!accessPattern.test(token || '')) throw new Error('邀请链接格式有误。')
    const info = await call('session?info', { token })
    setAccess({ ...info, token })
    return info.role
  }

  function showError(error, token) {
    if (state.access?.token !== token) return
    if (error.status === 401) {
      state.status = 'expired'
      state.error = '本场演示已结束或邀请无效，请返回演示入口。'
    } else if (!error.status || error.status >= 500) {
      state.status = 'offline'
      state.error = '暂时无法连接，正在重试。当前画面可能有延迟。'
    }
  }

  function markOnline() {
    const reconnect = state.status === 'offline'
    state.status = 'online'
    state.error = ''
    return reconnect
  }

  async function poll() {
    if (polling || !state.access || state.status === 'expired' || document.hidden) return
    const token = state.access.token
    polling = true
    try {
      const result = await call('session', { token })
      if (state.access?.token !== token) return
      const reconnect = markOnline()
      if (result.revision > revision || reconnect) {
        revision = Math.max(revision, result.revision)
        updated()
      }
    } catch (error) {
      showError(error, token)
    } finally {
      polling = false
      clearTimeout(timeout)
      if (state.access && state.status !== 'expired' && !document.hidden) {
        timeout = setTimeout(poll, refreshMs)
      }
    }
  }

  async function request(role, path, params = {}) {
    const access = state.access
    if (!access || access.role !== role) return { data: { code: 1, message: '请用对应身份的邀请链接进入。' } }
    try {
      const result = await call('request', { token: access.token, body: { path, params } })
      if (state.access?.token === access.token) markOnline()
      return { data: result.data }
    } catch (error) {
      showError(error, access.token)
      return { data: { code: 1, message: error.status ? error.message : '同步未确认，请刷新核对订单后重试。' } }
    }
  }

  function wake() {
    clearTimeout(timeout)
    if (!document.hidden) poll()
  }

  function invitation(role, query = {}) {
    const token = state.access?.invites?.[role]
    if (!token) return ''
    const url = new URL(window.location.href)
    url.hash = rolePaths[role] + '?' + new URLSearchParams({ ...query, invite: token })
    return url.href
  }

  document.addEventListener('visibilitychange', wake)
  window.addEventListener('online', wake)
  window.addEventListener('pageshow', wake)
  if (state.access) timeout = setTimeout(poll, 0)

  return { state, start, join, request, invitation, leave: () => setAccess(null) }
}
