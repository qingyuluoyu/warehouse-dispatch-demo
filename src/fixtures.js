export const addresses = [
  { id: 1, code: 'ADDR-DEMO-01', address: '演示收货点 A', contactPerson: '演示收货员' },
  { id: 2, code: 'ADDR-DEMO-02', address: '演示收货点 B · 北门交接台', contactPerson: '模拟收货员 B' },
  { id: 3, code: 'ADDR-DEMO-03', address: '演示收货点 C · 周转区', contactPerson: '模拟收货员 C' }
].map(address => ({ province: '河北省', city: '张家口市', area: '下花园区', ...address }))

export const vehicles = [
  { id: 1, name: '演示配送车', vehicleNo: 'VEH-DEMO-001', vehicleNumber: '演示 A0001', scheduleCode: 'RUN-DEMO-001' },
  { id: 2, name: '演示周转车', vehicleNo: 'VEH-DEMO-002', vehicleNumber: '演示 A0002', scheduleCode: null },
  { id: 3, name: '演示备用车', vehicleNo: 'VEH-DEMO-003', vehicleNumber: '演示 A0003', scheduleCode: null }
]

const bin = '防震周转箱'
const bag = '可回收打包袋'
const entries = [
  { id: 1, addressId: 1, status: '1', created: '12-29 20:14', goods: [[bin, 2, 36]] },
  { id: 2, addressId: 1, status: '2', created: '12-29 20:14', goods: [[bag, 5, 12]] },
  { id: 3, addressId: 2, status: '1', created: '12-29 22:37', goods: [[bin, 4, 36]] },
  { id: 4, addressId: 3, status: '3', created: '12-29 18:17', received: '12-29 20:17', goods: [[bin, 2, 36], [bag, 2, 12]] },
  { id: 5, addressId: 2, status: '3', created: '12-28 23:17', received: '12-29 01:17', goods: [[bag, 3, 12]] },
  { id: 6, addressId: 3, status: '1', created: '12-29 22:52', goods: [[bin, 3, 36]] },
  { id: 7, addressId: 2, status: '2', created: '12-29 20:11', goods: [[bin, 1, 36]] }
]

export const orders = entries.map(({ id, addressId, status, created, received, goods }) => ({
  id,
  code: 'ORD-DEMO-' + String(id).padStart(3, '0'),
  addressId,
  status,
  type: '1',
  content: goods.map(([name, amount]) => amount + ' 件' + name).join('、'),
  createDate: '2026-' + created,
  serviceDate: received ? '2026-' + received : null,
  afterOrderPrice: goods.reduce((total, [, amount, price]) => total + amount * price, 0),
  orderItem: goods.map(([dishesName, amount, unitPrice], index) => ({
    id: id * 10 + index, dishesName, amount, unitPrice
  }))
}))

export const stops = [
  { orderId: 2, vehicleId: 1, scheduleCode: 'RUN-DEMO-001', distance: 5400 },
  { orderId: 7, vehicleId: 1, scheduleCode: 'RUN-DEMO-001', distance: 2600 },
  { orderId: 4, vehicleId: 2, scheduleCode: 'RUN-DEMO-004', distance: 7200 },
  { orderId: 5, vehicleId: 2, scheduleCode: 'RUN-DEMO-005', distance: 5800 }
]

export const warehouse = { address: '张家口市下花园区 · 演示库' }
