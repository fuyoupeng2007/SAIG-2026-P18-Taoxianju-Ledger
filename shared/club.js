export const offers = {
  welcome: { title: '入会券', minimum: 1000, value: 200, days: 14 },
  drink: { title: '饮品券', minimum: 300, value: 100, days: 14, drinks: true },
  duo: { title: '双人餐券', minimum: 3000, value: 500, days: 30 },
  return: { title: '回访券', minimum: 1500, value: 300, days: 7 },
  light: { title: '早餐回访券', minimum: 800, value: 200, days: 7 },
  group: { title: '聚餐回访券', minimum: 3500, value: 600, days: 7 },
  daily: { title: '月卡常享券', minimum: 1200, value: 300, days: 30 },
  feast: { title: '月卡加餐券', minimum: 1800, value: 500, days: 30 },
  birthday: { title: '生日券', minimum: 1500, value: 500 },
}
export const passCost = 990
export const startingPoints = 200
export const visitOffers = ['return', 'light', 'group']
export function describeCoupon(c) {
  const [prefix, date, choice] = c.period.split(':')
  const key =
    prefix === 'return'
      ? choice || prefix
      : prefix === 'pass'
        ? choice
        : /^\d{4}-\d\d$/.test(prefix)
          ? 'birthday'
          : prefix
  const spec = offers[key]
  return { ...c, title: spec.title, minimum: spec.minimum, drinks: !!spec.drinks }
}
export function drinkTotal(lines, menu) {
  return lines.reduce(
    (n, l) =>
      n +
      (menu.find((d) => d.id === l.menu_item_id)?.category_id === 4
        ? l.price_cents * l.quantity
        : 0),
    0,
  )
}
