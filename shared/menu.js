export const sizes = { 小份: -100, 标准: 0, 大份: 200 }
export const hasSize = (item) => item.category_id <= 2 && item.price_cents > 100
export const unitPrice = (item, spec = '标准') =>
  item.price_cents + (hasSize(item) ? sizes[spec] : 0)
export function yuan(cents) {
  return (
    '¥' +
    Math.floor(cents / 100) +
    (cents % 100 ? '.' + String(cents % 100).padStart(2, '0') : '')
  )
}
export const stages = {
  pending: '待接单',
  preparing: '制作中',
  ready: '待取餐',
  completed: '已完成',
}
