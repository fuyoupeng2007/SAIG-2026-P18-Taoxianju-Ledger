const cn = '零一二三四五六七八九'
export function number(s) {
  s = s.replaceAll('两', '二').replaceAll('块钱', '元').replace('点', '.')
  if (/^\d+(\.\d{1,2})?$/.test(s)) return Number(s)
  const [whole, part = ''] = s.split('.')
  let total = 0,
    d = 0
  for (const c of whole) {
    const unit = { 十: 10, 百: 100, 千: 1000 }[c]
    if (unit) {
      total += (d || 1) * unit
      d = 0
    } else d = d * 10 + cn.indexOf(c)
  }
  return total + d + Number('0.' + [...part].map((x) => cn.indexOf(x)).join(''))
}
export function parse(s, items) {
  s = s
    .normalize('NFKC')
    .replace(/[\s，。！,]/g, '')
    .replace(/^今天/, '')
    .replace(/(?<!炸)面窝/, '炸面窝')
  const kind = /^(进了?|买了?|采购|购入|支出|进货)/.test(s)
    ? -1
    : /^(卖出|卖了?|售出|销售|收入)/.test(s)
      ? 1
      : 0
  if (!kind) return
  const dish = items
    .slice()
    .sort((a, b) => b.name.length - a.name.length)
    .find(
      (i) =>
        s.includes(i.name) ||
        s.includes(
          i.name.replace(/^(招牌|鲜豆浆$|鱼籽炸)/, (x) =>
            x === '鲜豆浆' ? '豆浆' : x === '鱼籽炸' ? '炸' : '',
          ),
        ),
    )
  const goods =
    kind > 0
      ? dish?.name
      : s.match(/面条|鱼籽|鸡蛋|青菜|牛肉|猪肉|面粉|葱花|黄豆|芝麻酱/)?.[0]
  const numbers = [
    ...s.matchAll(
      /([零一二两三四五六七八九十百千\d]+(?:[点.][零一二三四五六七八九\d]{1,2})?)(公斤|千克|斤|碗|杯|份|个|袋|包|箱|元|块)/g,
    ),
  ]
  const qty = numbers.find((x) => !['元', '块'].includes(x[2]))
  const cash = numbers.find((x) => ['元', '块'].includes(x[2]))
  if (
    !goods ||
    !qty ||
    numbers.length !== (cash ? 2 : 1) ||
    (!cash && kind < 0)
  )
    return
  const quantity = number(qty[1])
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999) return
  const amount =
    kind *
    (cash
      ? Math.round(number(cash[1]) * 100) * (/每|单价/.test(s) ? quantity : 1)
      : quantity * dish.price_cents)
  if (!Number.isSafeInteger(amount) || !amount || Math.abs(amount) > 99999999)
    return
  return { goods, quantity, unit: qty[2], amount_cents: amount }
}
