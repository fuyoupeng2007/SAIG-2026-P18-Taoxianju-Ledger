import { complianceGuard } from '../shared/compliance.js'
import { hasSize, unitPrice, yuan } from '../shared/menu.js'

const aliases = {
  鱼籽炸酱面: ['鱼子炸酱面', '炸酱面', '鱼籽面', '鱼籽杂酱面'],
  招牌热干面: ['热干面'],
  清汤鸡蛋面: ['鸡蛋面', '清汤面'],
  鲜肉小馄饨: ['小馄饨', '馄饨'],
  卤蛋: ['鸡蛋', '蛋'],
  加牛肉: ['牛肉'],
  加鱼籽: ['鱼籽'],
  炸面窝: ['面窝'],
  鲜豆浆: ['豆浆'],
  米酒糊: ['米酒'],
}
const qty = /([1-9]\d?|[一两二三四五六七八九十俩])(?:小|大)?[碗杯份个瓶袋盘]?/
const count = (s) =>
  Number(s) || '零一二三四五六七八九十'.indexOf(s.replace(/[两俩]/, '二'))
function matchItems(message, items) {
  const names = items
    .flatMap((item) =>
      [item.name, ...(aliases[item.name] || [])].map((name) => ({
        item,
        name,
      })),
    )
    .sort((a, b) => b.name.length - a.name.length)
  const matches = []
  let end = 0
  for (let i = 0; i < message.length; i++) {
    const found = names.find(({ name }) => message.startsWith(name, i))
    if (!found) continue
    const before = message.slice(end, i)
    end = i + found.name.length
    i = end - 1
    matches.push({ item: found.item, before, end })
  }
  return matches.flatMap(({ item, before, end }, i) => {
    if (/(不要|别放|不能吃|不吃|不加|过敏|忌|去掉|免|不放)$/.test(before))
      return []
    const after = matches[i + 1]?.before ?? message.slice(end)
    const suffix = (
      matches[i + 1] && qty.test(after) && !/[，,、和再配加来要+]/.test(after)
        ? ''
        : after
    ).split(/[，,、。和再配加来要+]/)[0]
    const prefix = before.split(/[，,、。和再配加来要+]/).at(-1)
    const amount = prefix.match(qty)?.[1] ?? suffix.match(qty)?.[1] ?? '一'
    const size = (prefix + suffix).match(/(大|小)(?:份|碗|号)/)?.[1]
    const spec = hasSize(item) && size ? size + '份' : '标准'
    return [{ item, quantity: count(amount), spec }]
  })
}
export function chat(message, menu) {
  const { items, version } = menu
  const m = message
    .normalize('NFKC')
    .replace(/\s/g, '')
    .replace(/不吃辣|不能吃辣|不要辣椒|不放辣椒/g, '免辣')
  const allergy = /过敏/.test(m)
  const mild =
    /小孩|孩子|老人|老年|长辈|宝宝|儿童|清淡|不吃辣|不辣|不要辣|免辣|少辣|不放辣|不能吃辣/.test(
      m,
    )
  const veg = /素食|吃素|不吃肉|素的/.test(m)
  const avoids = [
    ...m.matchAll(
      /(?:不吃|不能吃|过敏|不要|不加|免|不放|忌)(芝麻|花生|牛肉|猪肉|鸡蛋|蛋|海鲜|鱼|葱|香菜|肉|豆)/g,
    ),
  ].map((x) => x[1])
  const notes = [
    ...new Set(
      m.match(
        /不吃葱花?|不放香菜|不吃香菜|不要葱花?|少盐|不放葱花?|不要香菜|不辣|免辣|少辣|多放葱|不要辣|面煮软|煮软|不放辣/g,
      ) ?? [],
    ),
  ]
  const safe = (item) =>
    !allergy &&
    !item.sold_out &&
    !avoids
      .filter((x) => !['葱', '香菜'].includes(x))
      .some((x) =>
        (item.name + item.description).includes(x === '海鲜' ? '鱼' : x),
      ) &&
    (!veg || /素/.test(item.description)) &&
    (!mild || !/(红油|微辣|香辣|辣油)/.test(item.description))
  const requests = matchItems(m, items)
  const list = /菜单|有哪些|都有啥|有什么|能点啥|有什么吃的/.test(m)
  const askPrice = /价格|多少|几块|怎么卖|价钱/.test(m)
  const drinks = /饮料|饮品|喝的/.test(m)
  let chosen = requests.filter((r) => safe(r.item))
  let intro = askPrice ? '当前价格如下。' : '帮您配好了，确认后可加入餐篮。'
  if (!requests.length) {
    let pool = items.filter(safe)
    if (drinks) pool = pool.filter((x) => x.category_id === 4)
    else if (mild) pool = pool.filter((x) => /清淡|素食/.test(x.description))
    else if (!list && !askPrice) pool = pool.filter((x) => x.category_id <= 2)
    chosen = pool
      .slice(0, list || askPrice ? items.length : 3)
      .map((item) => ({ item, quantity: 1, spec: '标准' }))
    intro = list
      ? '现在可以点这些。'
      : mild
        ? '可以看看清淡口味，需要煮软请告诉店员。'
        : '可以试试这几款。'
  } else if (chosen.length !== requests.length) {
    intro = requests.some((x) => x.item.sold_out)
      ? '有菜品已售罄，已为您排除。'
      : '已排除与忌口冲突的菜品。'
  }
  if (/过敏|忌口/.test(m) || avoids.length)
    intro += '涉及忌口请与店员核实食材。'
  const intent =
    requests.length && !askPrice
      ? 'order'
      : list
        ? 'menu'
        : askPrice
          ? 'price'
          : 'recommend'
  const cards = chosen.map(({ item, quantity, spec }) => ({
    menu_item_id: item.id,
    name: item.name,
    quantity,
    spec,
    price_cents: unitPrice(item, spec),
    note: item.category_id <= 2 ? notes.join('、') : '',
  }))
  if (allergy) intro = '涉及过敏，请先与店员核对原料和制作环境。'
  else if (!cards.length && !requests.length)
    intro = '暂时没有符合条件的菜品，请向店员咨询。'
  const reply =
    intro +
    cards
      .map(
        (c) =>
          c.name +
          (c.spec === '标准' ? '' : c.spec) +
          ' ' +
          yuan(c.price_cents),
      )
      .join('，')
  if (!complianceGuard(reply, ...cards.flatMap((c) => [c.name, c.note])))
    return { version, reply: '请查看店内菜单。', cards: [] }
  return { version, reply, cards, intent }
}
