export const shift = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10)
export const todayCN = () => new Date(Date.now() + 28800000).toISOString().slice(0, 10)
export const weatherFactors = { 晴: 100, 多云: 98, 小雨: 90, 大雨: 80, 高温: 92, 降温: 105 }
const weekday = (d) => (new Date(d).getUTCDay() + 6) % 7
export const fold = (a) => {
  const sum = (fn) => a.reduce((total, x) => total + (x.voided ? 0 : fn(x)), 0)
  const income = sum((x) => Math.max(0, x.amount_cents)),
    cost = sum((x) => (x.source !== 'refund' ? Math.max(-x.amount_cents, 0) : 0)),
    refund = sum((x) => (x.source === 'refund' ? -x.amount_cents : 0))
  return {
    income,
    cost,
    refund,
    net: income - cost - refund,
    bowls: sum((x) => (x.unit === '碗' && x.amount_cents > 0 ? x.quantity : 0)),
    orders: sum((x) => (x.source === 'sale' ? 1 : 0)),
  }
}
export function monthly(entries, end) {
  const from = shift(end, -29)
  const weeks = []
  for (let d = from; d <= end; d = shift(d, 1)) {
    if (!weeks.length || weekday(d) === 0) weeks.push({ from: d, rows: [] })
    const week = weeks[weeks.length - 1]
    week.to = d
    week.rows.push({ day: d, ...fold(entries.filter((e) => e.day === d)) })
  }
  for (const week of weeks)
    Object.assign(week, fold(entries.filter((e) => e.day >= week.from && e.day <= week.to)))
  return { from, to: end, weeks, ...fold(entries.filter((e) => e.day >= from && e.day <= end)) }
}
export function demoDays(items, end) {
  return Array.from({ length: 30 }, (_, i) => {
    const day = shift(end, i - 29),
      weather = Object.keys(weatherFactors)[i % 6]
    const entries = []
    function add(goods, quantity, unit, amount_cents) {
      entries.push({
        day,
        goods,
        quantity,
        unit,
        amount_cents,
        source: 'demo',
        created_at: Date.parse(day + 'T08:00:00+08:00') + entries.length * 900000,
      })
    }
    for (const item of items) {
      const base = item.id === 1 ? 24 : item.id === 2 ? 33 : item.category_id <= 2 ? 7 : 5
      const n = Math.max(
        1,
        Math.round(
          0.215 *
            ((((base + ((i * 7 + item.id * 3) % 9)) * weatherFactors[weather]) / 100) *
              (weekday(day) >= 5 ? 1.12 : 1)),
        ),
      )
      add(item.name, n, ['', '碗', '碗', '份', '杯'][item.category_id], n * item.price_cents)
    }
    const jin = Math.ceil(
      (entries
        .filter((x) => x.unit === '碗' && !x.goods.includes('馄饨'))
        .reduce((n, x) => n + x.quantity, 0) *
        150) /
        500,
    )
    const beef = Math.max(
      1,
      Math.ceil(entries.reduce((n, x) => n + (recipes[x.goods]?.牛肉 || 0) * x.quantity, 0) / 500),
    )
    add('面条', jin, '斤', -jin * 300)
    add('牛肉', beef, '斤', -beef * 3500)
    add('蔬菜与调料', 1, '批', -5800 - (i % 7) * 300)
    add('人工及杂费', 1, '笔', -11000)
    return { day, weather, entries, sales: fold(entries).income }
  })
}
// Grams per portion except eggs. Unit prices in cents per kilo or per egg.
const supplies = [
  ['主食', '面条', 600],
  ['主食', '馄饨皮', 1000],
  ['主食', '米浆', 550],
  ['主食', '糯米', 900],
  ['肉蛋', '牛肉', 7000],
  ['肉蛋', '猪肉', 2600],
  ['肉蛋', '鸡肉', 2400],
  ['肉蛋', '排骨', 4200],
  ['肉蛋', '鸡蛋', 85],
  ['肉蛋', '鱼籽', 9600],
  ['蔬菜', '青菜', 500],
  ['蔬菜', '葱花', 1100],
  ['蔬菜', '黄瓜', 600],
  ['蔬菜', '香菇', 1600],
  ['酱料饮品', '芝麻酱', 2800],
  ['酱料饮品', '黄豆', 1000],
  ['酱料饮品', '黑豆', 1500],
  ['酱料饮品', '乌梅', 3800],
  ['酱料饮品', '冰糖', 900],
]
const recipes = {
  鱼籽炸酱面: { 鱼籽: 20, 猪肉: 40, 葱花: 4 },
  招牌热干面: { 芝麻酱: 22, 葱花: 5 },
  牛肉拌面: { 牛肉: 65 },
  素拌面: { 青菜: 50, 香菇: 25 },
  清汤鸡蛋面: { 青菜: 40, 鸡蛋: 1 },
  鲜肉小馄饨: { 馄饨皮: 85, 猪肉: 60 },
  牛肉汤面: { 牛肉: 70 },
  青菜汤面: { 青菜: 90 },
  卤蛋: { 鸡蛋: 1 },
  加牛肉: { 牛肉: 35 },
  加鱼籽: { 鱼籽: 20 },
  炸面窝: { 米浆: 80 },
  鲜豆浆: { 黄豆: 30 },
  米酒糊: { 糯米: 50 },
  酸梅汤: { 乌梅: 12, 冰糖: 15 },
  葱油拌面: { 葱花: 18 },
  鸡丝凉面: { 鸡肉: 55, 黄瓜: 30, 芝麻酱: 15 },
  排骨汤面: { 排骨: 90, 青菜: 40 },
  香菇鸡汤面: { 鸡肉: 70, 香菇: 30, 青菜: 40 },
  茶叶蛋: { 鸡蛋: 1 },
  卤牛肉: { 牛肉: 80 },
  凉拌黄瓜: { 黄瓜: 150 },
  黑豆浆: { 黑豆: 30 },
  桂花米酿: { 糯米: 50 },
}
export function forecast(items, entries, sales, end, weather) {
  const day = shift(end, 1),
    from = shift(end, -6),
    factor = weatherFactors[weather]
  const active = entries.filter(
    (e) => e.day >= from && e.day <= end && e.amount_cents > 0 && !e.voided,
  )
  const days = new Set(active.map((e) => e.day)).size
  const weekend = weekday(day) >= 5
  const dayFactor = days < 3 ? 100 : weekend ? 112 : 100
  const all = [...active.filter((e) => e.source !== 'sale' && e.unit !== '笔'), ...sales]
  const dishes = items
    .map((item) => {
      const matching = all.filter((e) => e.goods === item.name)
      const units = matching.reduce((n, e) => n + e.quantity, 0)
      const today = matching.filter((e) => e.day === end).reduce((n, e) => n + e.quantity, 0)
      const delta =
        weather === '高温'
          ? /凉|酸梅/.test(item.name)
            ? 20
            : item.category_id === 2
              ? -10
              : 0
          : weather === '降温'
            ? item.category_id === 2
              ? 12
              : /凉|酸梅/.test(item.name)
                ? -20
                : 0
            : 0
      const exact = days ? (units * (factor + delta) * dayFactor) / (days * 10000) : 0
      return {
        name: item.name,
        units,
        today,
        exact,
        expected: Math.floor(exact),
        delta,
        main: item.category_id <= 2,
      }
    })
    .sort((a, b) => b.expected - a.expected)
  // Round once per category, then allocate whole portions by largest remainder.
  for (const main of [true, false]) {
    const group = dishes.filter((x) => x.main === main)
    const left = Math.round(group.reduce((n, x) => n + x.exact - x.expected, 0))
    group.sort((a, b) => b.exact - b.expected - (a.exact - a.expected))
    for (const x of group.slice(0, left)) x.expected++
  }
  dishes.sort((a, b) => b.expected - a.expected || b.units - a.units)
  const materials = supplies.map(([group, name, price]) => {
    const sources = []
    let amount = 0
    for (const x of dishes) {
      const per =
        name === '面条' && x.main && !x.name.includes('馄饨') ? 150 : recipes[x.name]?.[name]
      if (per && x.expected) {
        amount += per * x.expected
        sources.push(x.name + ' ' + x.expected + '×' + per)
      }
    }
    const egg = name === '鸡蛋'
    return {
      group,
      name,
      unit: egg ? '个' : '克',
      amount,
      cost: Math.round((amount * price) / (egg ? 1 : 1000)),
      reason: sources.join('、') || '近七日无对应销量',
    }
  })
  const sum = (key, match) => dishes.filter(match).reduce((n, x) => n + x[key], 0)
  const bowls = sum('expected', (x) => x.main),
    roe = sum('expected', (x) => /鱼籽.*面/.test(x.name))
  const first = Math.ceil(bowls * 0.4),
    noon = Math.min(bowls - first, Math.round(bowls * 0.4))
  const today = sum('today', (x) => x.main)
  const series = Array.from({ length: 7 }, (_, i) => {
    const dt = shift(from, i)
    const list = active.filter((e) => e.day === dt)
    return { day: dt, bowls: fold(list).bowls, recorded: list.length > 0 }
  })
  const total = sum('units', (x) => x.main)
  const noodles = sum('expected', (x) => x.main && !x.name.includes('馄饨'))
  const demo = active.some((x) => x.source === 'demo')
  const average = days ? Number((total / days).toFixed(1)) : 0
  const logic =
    '近七天有 ' +
    days +
    ' 个销售日，主食共 ' +
    total +
    ' 碗，日均 ' +
    average +
    ' 碗。' +
    (series[6].recorded
      ? '当天卖出 ' +
        today +
        ' 碗，' +
        (today === average
          ? '与日均持平。'
          : (today > average ? '比日均多 ' : '比日均少 ') +
            Number(Math.abs(today - average).toFixed(1)) +
            ' 碗。')
      : '当天未录销量，不按零销量摊低均值。') +
    '按' +
    weather +
    ' × ' +
    factor / 100 +
    '、' +
    (weekend ? '周末' : '工作日') +
    ' × ' +
    dayFactor / 100 +
    (weekend && days < 3 ? '（不足三天，不加量）' : '') +
    '，' +
    (dishes.some((x) => x.delta) ? '再按冷热菜修正，' : '') +
    '预计 ' +
    bowls +
    ' 碗。'
  return {
    day,
    from,
    to: end,
    days,
    weather,
    weatherOptions: Object.keys(weatherFactors),
    factor,
    dayFactor,
    weekend,
    dishes,
    today,
    series,
    average,
    noodles,
    demo,
    logic,
    materials,
    cost: materials.reduce((n, x) => n + x.cost, 0),
    bowls,
    roe,
    flour: materials[0].amount,
    spawn: roe * 20,
    total: sum('units', (x) => x.main),
    fish: sum('units', (x) => /鱼籽.*面/.test(x.name)),
    rhythm:
      '开店前备 ' +
      first +
      ' 碗，午市前再备 ' +
      noon +
      ' 碗，晚市预留 ' +
      (bowls - first - noon) +
      ' 碗。每轮按已售和余量调整，凉面与配菜分批拌。',
    assumption:
      '按在售菜单逐菜计算近七天日均，乘天气和日期系数，合计四舍五入后按小数余量分配。高温凉食加 20、汤类减 10 个百分点，降温汤类加 12、凉食减 20 个百分点。系数、配方及成本为试用假设，未扣库存。',
  }
}
