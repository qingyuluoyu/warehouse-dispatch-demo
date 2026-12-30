import { addresses } from './fixtures.js'

const header = ['订单号', '地址编号', '商品名称', '数量', '单价']
export const sampleCsv = [
  header.join(','),
  'PILOT-001,ADDR-DEMO-01,防震周转箱,3,36.00',
  'PILOT-001,ADDR-DEMO-01,可回收打包袋,2,12.00',
  'PILOT-002,ADDR-DEMO-03,防震周转箱,2,36.00'
].join('\r\n') + '\r\n'

function readRows(text) {
  const rows = []
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  let fields = []
  let value = ''
  let quoted = false
  let closed = false
  let line = 1
  let rowLine = 1

  for (let index = 0; index <= source.length; index++) {
    const char = index === source.length ? '\n' : source[index]
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        value += '"'
        index++
      } else if (char === '"') {
        quoted = false
        closed = true
      } else {
        value += char
        if (char === '\n') line++
      }
    } else if (char === ',' || char === '\n') {
      fields.push(value.trim())
      value = ''
      closed = false
      if (char === '\n') {
        if (fields.some(Boolean)) rows.push({ line: rowLine, fields })
        fields = []
        rowLine = ++line
      }
    } else if (char === '"' && !value.trim() && !closed) {
      value = ''
      quoted = true
    } else if ((closed && char.trim()) || char === '"') {
      throw new Error('第 ' + line + ' 行的引号格式有误。')
    } else {
      value += char
    }
  }
  if (quoted) throw new Error('第 ' + rowLine + ' 行的引号没有闭合。')
  return rows
}

function sameItems(left, right) {
  const itemKey = item => JSON.stringify([item.dishesName, item.amount, Math.round(item.unitPrice * 100)])
  const normalize = items => items.map(itemKey).sort()
  return JSON.stringify(normalize(left)) === JSON.stringify(normalize(right))
}

export function validateCsv(text, existingOrders) {
  const result = { orders: [], skipped: [], issues: [] }
  if (typeof text !== 'string' || text.length > 150000) {
    result.issues.push({ line: 0, message: '请选择不超过 150 KB 的 UTF-8 CSV 文件。' })
    return result
  }

  let rows
  try {
    rows = readRows(text)
  } catch (error) {
    result.issues.push({ line: 0, message: error.message })
    return result
  }
  const first = rows.shift()
  if (!first || first.fields.join('|') !== header.join('|')) {
    result.issues.push({ line: first ? first.line : 1, message: '表头应为「订单号、地址编号、商品名称、数量、单价」。' })
    return result
  }

  const grouped = new Map()
  const invalid = new Set()
  for (const { fields, line } of rows) {
    const [rawCode, addressCode, dishesName, quantity, price] = fields
    const code = rawCode.toUpperCase()
    const address = addresses.find(item => item.code === addressCode)
    let message = ''
    if (fields.length !== header.length) message = '这一行应有 5 列。'
    else if (!/^[A-Z0-9][A-Z0-9_-]{0,39}$/.test(code)) message = '订单号应为 1–40 位字母、数字、短横线或下划线。'
    else if (!address) message = '地址编号须为 ADDR-DEMO-01、02 或 03。'
    else if (!dishesName || dishesName.length > 80) message = '请填写不超过 80 字的商品名称。'
    else if (!/^[1-9][0-9]{0,3}$/.test(quantity)) message = '数量应为 1–9999 的整数。'
    else if (!/^\d{1,5}(\.\d{1,2})?$/.test(price)) message = '单价应为非负金额，最多两位小数。'
    else if (grouped.has(code) && grouped.get(code).addressId !== address.id) message = '同一订单的各商品行须使用同一地址。'

    if (message) {
      invalid.add(code)
      result.issues.push({ line, code, message })
      continue
    }
    if (!grouped.has(code)) grouped.set(code, { code, line, addressId: address.id, orderItem: [] })
    grouped.get(code).orderItem.push({ dishesName, amount: Number(quantity), unitPrice: Number(price) })
  }

  for (const order of grouped.values()) {
    if (invalid.has(order.code)) continue
    const existing = existingOrders.find(item => item.code === order.code)
    if (!existing) {
      result.orders.push(order)
    } else if (existing.addressId === order.addressId && sameItems(existing.orderItem, order.orderItem)) {
      result.skipped.push(order.code)
    } else {
      result.issues.push({ line: order.line, code: order.code, message: '订单号已存在，内容与已有记录不同。' })
    }
  }
  if (!rows.length) result.issues.push({ line: first.line, message: 'CSV 里还没有订单行。' })
  return result
}
