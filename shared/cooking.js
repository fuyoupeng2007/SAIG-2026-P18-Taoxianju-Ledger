// Times are per serving with stocks, cooked toppings and beverages prepared before service.
export const prepRows = [
  ['干拌面', '鱼籽炸酱面', 180, '煮面、沥水，再拌酱加鱼籽'],
  ['干拌面', '招牌热干面', 120, '熟面回烫、沥水、拌芝麻酱'],
  ['干拌面', '牛肉拌面', 180, '煮面、拌汁、铺熟牛肉'],
  ['干拌面', '素拌面', 150, '烫青菜、拌面、加香菇'],
  ['干拌面', '葱油拌面', 120, '回烫面条、拌葱油'],
  ['干拌面', '鸡丝凉面', 150, '拌凉面、配熟鸡丝和黄瓜'],
  ['汤面馄饨', '清汤鸡蛋面', 210, '煮面、配鸡蛋青菜、浇汤'],
  ['汤面馄饨', '鲜肉小馄饨', 300, '已包好的馄饨现煮、配汤'],
  ['汤面馄饨', '牛肉汤面', 240, '煮面、配热汤及熟牛肉'],
  ['汤面馄饨', '青菜汤面', 180, '煮面、烫青菜、浇汤'],
  ['汤面馄饨', '排骨汤面', 270, '熟排骨回热、煮面、盛汤'],
  ['汤面馄饨', '香菇鸡汤面', 240, '煮面、配香菇鸡肉和热汤'],
  ['小食加料', '卤蛋', 60, '取熟卤蛋、切配装盘'],
  ['小食加料', '加牛肉', 90, '熟牛肉切片、回热分装'],
  ['小食加料', '加鱼籽', 60, '称量、分装加料'],
  ['小食加料', '炸面窝', 240, '下浆、炸制、沥油'],
  ['小食加料', '茶叶蛋', 60, '取熟蛋、装袋'],
  ['小食加料', '卤牛肉', 120, '切片、配蘸料、摆盘'],
  ['小食加料', '凉拌黄瓜', 120, '拍切、调味、拌匀'],
  ['饮品', '鲜豆浆', 60, '已煮好，按杯分装'],
  ['饮品', '米酒糊', 150, '加热、搅匀、盛杯'],
  ['饮品', '酸梅汤', 60, '已熬好，按杯分装'],
  ['饮品', '黑豆浆', 60, '已煮好，按杯分装'],
  ['饮品', '桂花米酿', 120, '回热、加桂花、盛杯'],
]
const secondsByName = new Map(prepRows.map(([, name, sec]) => [name, sec]))
export function dishSeconds(dish) {
  return (
    secondsByName.get(dish.name) ?? ({ 1: 180, 2: 240, 3: 120, 4: 60 }[dish.category_id] || 180)
  )
}
export function durationText(seconds) {
  const m = Math.floor(seconds / 60),
    s = seconds % 60
  return (m ? m + ' 分钟' : '') + (s ? (m ? ' ' : '') + s + ' 秒' : '') || '0 秒'
}
export const timeGuide =
  '主食、小食、饮品可同时做。主食每批最多 4 碗，小食和饮品各 6 份。每批按最慢一份计时，分批累加，整单取三组中最长的时间。'
export function cookSeconds(lines, items) {
  const groups = [[], [], []]
  for (const l of lines) {
    const dish = items.find((d) => d.id === l.menu_item_id) || l
    const group = dish.category_id === 4 ? 2 : dish.category_id === 3 ? 1 : 0
    for (let i = 0; i < l.quantity; i++) groups[group].push(dishSeconds(dish))
  }
  return Math.max(
    ...groups.map((g, i) =>
      g.sort((a, b) => b - a).reduce((n, sec, k) => (k % (i ? 6 : 4) === 0 ? n + sec : n), 0),
    ),
  )
}
