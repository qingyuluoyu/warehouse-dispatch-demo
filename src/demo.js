import { orders } from './fixtures.js'
import { initialState } from './fulfillment.js'
import { demoCommand, demoQuery, demoRoles, failure } from './demo-operations.js'

export { demoRoles }

const legacyPrefix = 'warehouse-dispatch-demo:v1:'
const storageKey = 'warehouse-dispatch-demo:v2:state'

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
    if (!Object.hasOwn(demoRoles, role)) return { data: failure('当前身份不可用。') }
    const operation = demoCommand(path)
    if (operation) {
      if (operation.role !== role) return { data: failure('请切换到对应演示身份。') }
      return change((state, at) => operation.apply(state, options, at))
    }
    return { data: demoQuery(readState(), role, path, options) }
  }

  function reset() {
    return serial(() => saveState(initialState()))
  }

  return { request, reset }
}
