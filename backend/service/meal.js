import { integer } from './store.js'
import { number } from '../Ledger.js'
import { unitPrice, hasSize, yuan } from '../../shared/menu.js'
const aliases = {
  鱼籽炸酱面: ['炸酱面', '杂酱面', '鱼籽面', '鱼子炸酱面', '鱼子面', '鱼籽杂酱面', '渔子炸酱面'],
  招牌热干面: ['热干面', '热干麺', '热干', '热干绵'],
  鲜豆浆: ['豆浆', '豆桨'],
  鲜肉小馄饨: ['小馄饨', '馄饨', '云吞', '抄手'],
  清汤鸡蛋面: ['鸡蛋面', '清汤面'],
  卤蛋: ['卤鸡蛋', '卤蛋蛋'],
  炸面窝: ['面窝'],
  素拌面: ['素干面'],
  米酒糊: ['米酒'],
  牛肉拌面: ['牛肉干拌面'],
}
export const common = /[零一两二三四五六七八九十百千0-9]+(?:[点.][零一二三四五六七八九0-9]{1,2})?/
export const extract = (s, pre = '', post = '') =>
  s.match(new RegExp(pre + '(' + common.source + ')' + post))?.[1]
const people = (x) => extract(x, '', '个?(?:人|位|口|大人)')
const count = (x, max = 30) => {
  const n = x && number(x)
  return integer(n, 1, max) ? n : 0
}
export function matches(q, menu) {
  const names = new Map()
  for (const item of menu.items) names.set(item.name, item)
  for (const item of menu.items)
    for (const n of aliases[item.name] || []) if (!names.has(n)) names.set(n, item)
  const sorted = [...names].sort(([a], [b]) => b.length - a.length)
  const hits = []
  for (let i = 0; i < q.length;) {
    const found = sorted.find(([name]) => q.startsWith(name, i))
    if (!found) {
      i++
      continue
    }
    const [name, dish] = found
    hits.push({ name, dish, index: i, end: i + name.length })
    i += name.length
  }
  return hits.map((h, i) => {
    const before = q.slice(i ? hits[i - 1].end : 0, h.index),
      after = q.slice(h.end, hits[i + 1]?.index)
    const qty =
      extract(before, '', '(?:大|小)?(?:份|碗|杯|个|盘|瓶|颗|客)?(?:的)?(?:大份|小份|标准)?$') ||
      extract(after, '^(?:要|来|给我)?', '(?:份|碗|杯|个|盘|瓶|颗|客)')
    const neg =
      /(?:取消|删掉?|去掉?|别要|不要|不吃|不喝|移除|不想要?|不要再加|除了|别放)$/.test(before) ||
      /^(?:不要了|删掉|去掉)/.test(after)
    return { ...h, before, after, neg, qty: qty ? count(qty) || -1 : 0 }
  })
}
function specFor(x) {
  return /大份|大碗|加大/.test(x)
    ? '大份'
    : /小份|小碗|小号/.test(x)
      ? '小份'
      : /标准|正常份/.test(x)
        ? '标准'
        : ''
}
function noteFor(q) {
  return [
    [/不(?:太喜欢|喜欢|想吃|要|放|吃|加)?(?:辣|放辣)|免辣|去辣|别(?:放|加)?辣|忌辣|零辣/, '不要辣'],
    [/不(?:太喜欢|喜欢|想放|要|放|吃|加)?(?:葱|放葱)|去葱|免葱|别(?:放|加)?葱/, '不要葱'],
    [/不(?:要|放|吃|加)?香菜|去香菜|免香菜|别(?:放|加)?香菜/, '不要香菜'],
    [/少盐|淡一点/, '少盐'],
    [/少油/, '少油'],
    [/酱.{0,2}分开/, '酱料分开'],
    [/软一点|煮软/, '煮软一点'],
    [/少辣|微辣/, '微辣'],
  ]
    .filter(([r]) => r.test(q))
    .map(([, v]) => v)
}
export const sum = (lines) => lines.reduce((a, x) => a + x.quantity * x.price_cents, 0)
function merge(lines) {
  const out = []
  for (const x of lines) {
    const y = out.find(
      (z) => z.menu_item_id === x.menu_item_id && z.spec === x.spec && z.note === x.note,
    )
    if (y) y.quantity += x.quantity
    else out.push({ ...x })
  }
  return out
}
function line(d, quantity = 1, spec = '标准', note = '') {
  if (!hasSize(d)) spec = '标准'
  return {
    menu_item_id: d.id,
    name: d.name,
    quantity,
    spec,
    price_cents: unitPrice(d, spec),
    note: d.category_id === 4 ? '' : note,
  }
}
const listInput = (data, menu) =>
  (Array.isArray(data) ? data : []).slice(0, 60).flatMap((x) => {
    const d = menu.items.find((i) => i.id === x?.menu_item_id)
    if (!d || !integer(x?.quantity, 1, 99)) return []
    return [
      line(
        d,
        x.quantity,
        ['标准', '大份', '小份'].includes(x.spec) ? x.spec : '标准',
        typeof x.note === 'string' ? x.note.slice(0, 50) : '',
      ),
    ]
  })
const spicy = (d) => /辣|红油/.test(d.description.replace(/不辣|无辣/g, ''))
function obey(d, p) {
  const x = d.name + d.description
  return (
    !d.sold_out &&
    !p.skip.includes(d.id) &&
    (!p.mild || !spicy(d)) &&
    (!p.veg || (!/[鸡猪鱼牛羊肉虾酒蛋]/.test(x) && /素|青菜|黄豆|乌梅|面窝/.test(x))) &&
    (!p.noBeef || !/牛肉/.test(x)) &&
    (!p.noPork || !/猪肉|鲜肉|肉酱/.test(x)) &&
    (!p.noFish || !/鱼/.test(x)) &&
    (!p.noEgg || !/鸡蛋|卤蛋/.test(x)) &&
    (!p.noSesame || !/芝麻/.test(x)) &&
    (!p.noWine || !/酒/.test(x)) &&
    (!p.noSoy || !/豆浆|黄豆/.test(x))
  )
}
function eligible(d, p) {
  if (!obey(d, p)) return false
  if (d.category_id === 4)
    return (!p.warm || /温|热/.test(d.description)) && (!p.cold || /凉|冰|冷/.test(d.description))
  if (d.category_id > 2) return true
  return (
    (!p.light || /清淡|清汤|素汤/.test(d.description + d.name)) &&
    (!p.hot || spicy(d)) &&
    (!p.soup || d.category_id === 2) &&
    (!p.dry || d.category_id === 1) &&
    (!p.meat || /肉|馄饨/.test(d.name + d.description)) &&
    (!p.beef || /牛肉/.test(d.name + d.description)) &&
    (!p.roe || /鱼籽/.test(d.name + d.description)) &&
    (!p.sesame || /芝麻/.test(d.description))
  )
}
function preferences(q, base, hits) {
  const old = base && typeof base === 'object' ? base : {}
  const n = people(q),
    who = n ? count(n, 12) : integer(old.who, 1, 12) ? old.who : 1
  const amount =
    extract(q, '', '(?:元|块钱?|人民币)') ||
    extract(q, '(?:预算|不超过|最多花|限额|手头有|有)', '(?:以内|之内|以下|左右)?')
  const limit = amount
    ? Math.round(number(amount) * 100) * (/人均|每人|一人(?:只)?有/.test(q) ? who : 1)
    : /不限预算|预算不限|放宽预算|不管预算/.test(q)
      ? 0
      : integer(old.limit, 0, 9999999)
        ? old.limit
        : 0
  const p = {
    who,
    limit,
    spec: specFor(q) || (['大份', '小份'].includes(old.spec) ? old.spec : '标准'),
    skip: [
      ...new Set([
        ...(Array.isArray(old.skip) ? old.skip.filter((x) => integer(x)).slice(-20) : []),
        ...hits.filter((h) => h.neg).map((h) => h.dish.id),
      ]),
    ],
  }
  const pairs = {
    mild: [
      /不(?:太喜欢|喜欢|想吃|要|放|吃|加)?辣|不.{0,2}辣|清淡|忌辣|免辣|小朋友|孩子|少油|别放辣/,
      /能吃辣|想吃辣|要辣的|喜欢辣/,
    ],
    hot: [
      /想吃辣|要辣的|爱吃辣|喜欢辣|^辣的|吃辣的|辣一点|来点辣|香辣|麻辣/,
      /不.{0,2}辣|清淡|忌辣|免辣/,
    ],
    meat: [/吃肉|肉多|要肉|有肉|荤的|吃荤/, /不.{0,2}肉|吃素|素食/],
    beef: [/吃牛肉|要牛肉|牛肉的|带牛肉/, /不(?:想吃|要|吃|加)?牛肉/],
    sesame: [/爱芝麻|喜欢芝麻|想吃芝麻|芝麻味/, /不.{0,3}芝麻/],
    roe: [/有鱼籽|带鱼籽|要鱼籽|喜欢鱼籽/, /不.{0,3}鱼籽/],
    veg: [/素食|全素|吃素|纯素|不要肉|不吃肉|素的|素面|素餐/, /改吃肉|要荤的/],
    noBeef: [/不(?:想吃|要|吃|加)?牛肉|忌牛肉/],
    noPork: [/不(?:想吃|要|吃|加)?猪肉|忌猪肉/],
    noFish: [/不(?:想吃|要|吃|加)?鱼|忌鱼/],
    noEgg: [/不(?:想吃|要|吃|加)?(?:鸡蛋|蛋)|忌蛋/],
    noSesame: [/不(?:想吃|要|吃|加)?芝麻/],
    noWine: [/不(?:想喝|要|喝|加)?酒|孩子|小朋友/],
    noSoy: [/不(?:想喝|要|喝|加)?(?:豆浆|黄豆)/],
    light: [/清淡|少油|淡点/, /重口|浓一点/],
    soup: [
      /喝汤|带汤|有汤|汤面|汤汤水水|热汤|汤的|暖和的|暖乎乎/,
      /干拌|不(?:要|喝|加|吃|想喝|想要|配)?汤/,
    ],
    dry: [/干拌|不(?:要|喝|加|吃|想喝|想要|配)?汤|干的/, /带汤|喝汤|汤面类/],
    drink: [
      /口渴|想喝点|饮[料品]|喝的|喝点|解渴|配.{0,2}喝|一杯|两杯|热饮|冷饮|凉饮/,
      /不(?:要|配|喝|加|需要|搭配|想要)?(?:饮料|饮品|喝的)|去掉饮[料品]/,
    ],
    warm: [/温饮|热饮|热的喝|喝.{0,2}热|暖饮/, /凉饮|冷饮|冰的/],
    cold: [/凉饮|冷饮|冰的|喝.{0,2}凉|解暑|酸酸甜甜/, /温饮|热饮/],
    snack: [/小吃|小食|加点料|配菜/, /不.{0,2}小[吃食]/],
    cheap: [/省钱|便宜|实惠|花钱少|节省|划算|经济/, /丰盛/],
  }
  for (const [key, [add, remove]] of Object.entries(pairs))
    p[key] = remove?.test(q) ? false : add.test(q) || old[key] === true
  const ns = noteFor(q)
  p.notes = [
    ...new Set([
      ...(Array.isArray(old.notes)
        ? old.notes.filter((x) => typeof x === 'string' && x.length <= 8).slice(0, 6)
        : []),
      ...ns,
    ]),
  ].filter((x) => x !== '不要辣' || p.mild)
  if (p.mild) p.notes = p.notes.filter((x) => x !== '微辣')
  return p
}
const relevant = [
  'mild',
  'hot',
  'veg',
  'meat',
  'beef',
  'sesame',
  'roe',
  'noPork',
  'noFish',
  'noEgg',
  'noSesame',
  'noSoy',
  'noWine',
  'noBeef',
  'light',
  'soup',
  'dry',
]
function groupRules(q, p, more, ctx) {
  const marks = [...q.matchAll(/(?:一|1)(?:个(?:人)?|人|位|碗)(?=[^元])/g)]
  let rules = []
  if (marks.length >= 2 && marks.length <= 6) {
    const fragments = marks.map((m, i) =>
      q.slice(m.index + m[0].length, marks[i + 1]?.index).replace(/[,，。和另]+$/, ''),
    )
    if (fragments.every((x) => /辣|素|荤|肉|汤|拌|清淡|鱼|芝麻|小份|大份|放葱/.test(x)))
      rules = fragments
  }
  if (!rules.length && more && Array.isArray(ctx.prefs?.group))
    rules = ctx.prefs.group.filter((s) => typeof s === 'string' && s.length <= 60).slice(0, 6)
  if (!rules.length) return []
  p.group = rules
  p.who = rules.length
  const common = marks.length >= 2 ? q.slice(0, marks[0].index) : q
  const shared = preferences(common, null, [])
  for (const k of relevant) p[k] = shared[k]
  p.notes = shared.notes
  return rules.map((v) => {
    const local = preferences(v, null, [])
    const result = {
      ...p,
      spec: specFor(q) && /都/.test(q) ? p.spec : specFor(v) || '标准',
      notes: [...new Set([...shared.notes, ...local.notes])],
    }
    for (const key of relevant) result[key] = shared[key] || local[key]
    return result
  })
}
function splitSizes(q, lines, items) {
  const combo =
    /(?:一|1)(?:碗|份|个)?大(?:碗|份)?[,，、和另再加\s]*(?:一|1)(?:碗|份|个)?小|(?:一|1)(?:碗|份|个)?小(?:碗|份)?[,，、和另再加\s]*(?:一|1)(?:碗|份|个)?大|大小(?:份|碗)?各一/.test(
      q,
    )
  const oneNote =
    /(?:一|1)(?:份|碗)(?:不要葱|不放葱|不要辣|不放辣)[,，、和另外一1]*(?:碗|份)?(?:正常|照旧|标准)/.test(
      q,
    )
  if (!combo && !oneNote) return lines
  if (
    lines
      .filter((l) => items.find((i) => l.menu_item_id === i.id)?.category_id <= 2)
      .reduce((n, l) => n + l.quantity, 0) !== 2
  )
    return lines
  let idx = 0
  return lines.flatMap((l) => {
    const d = items.find((i) => i.id === l.menu_item_id)
    if (!hasSize(d)) return [l]
    return Array.from({ length: l.quantity }, () => {
      const n = idx++
      return line(d, 1, combo ? (n ? '小份' : '大份') : l.spec, oneNote && n ? '' : l.note)
    })
  })
}
function outside(q, menu) {
  if (/不要|不吃|不用|不喝|不喜欢|换掉/.test(q)) return ''
  const extra = q.match(
    /番茄|西红柿|螺蛳粉|刀削面|拉面|意大利面|意面|担担面|凉皮|炒饭|蛋炒饭|米饭|盖浇饭|排骨|炸鸡|饺子|包子|牛奶|奶茶|可乐|雪碧|咖啡|汉堡|披萨|酸辣粉|炒粉|咖喱|烤鸭|馒头|小龙虾|炸串|乌冬|鸡腿|海鲜|虾仁|油条|鲜榨果汁|冰淇淋|冰激凌|烧烤/,
  )
  return extra && !menu.items.some((i) => i.name.includes(extra[0]) || i.description.includes(extra[0]))
    ? extra[0]
    : ''
}
// Beam search preserves low-price alternatives at every step to meet a shared group budget.
function optimize(items, p, base = [], avoid = [], preferred = [], groups = []) {
  const pool = items.filter((d) => eligible(d, p))
  const options = [
    pool.filter((i) => i.category_id <= 2),
    pool.filter((i) => i.category_id === 4),
    pool.filter((i) => i.category_id === 3),
  ]
  const need = [p.who, p.drink ? p.who : 0, p.snack ? 1 : 0]
  const have = [0, 0, 0],
    counts = {}
  for (const l of base) {
    const d = items.find((x) => x.id === l.menu_item_id)
    have[d.category_id <= 2 ? 0 : d.category_id === 4 ? 1 : 2] += l.quantity
    counts[d.id] = (counts[d.id] || 0) + l.quantity
  }
  const requests = need.flatMap((n, k) => Array(Math.max(0, n - have[k])).fill(k))
  let beam = [{ lines: base, total: sum(base), counts, score: 0 }]
  let cursor = 0
  for (const k of requests) {
    const next = []
    const target = k === 0 && groups.length ? groups[cursor++] : p
    const source =
      target === p ? options[k] : items.filter((d) => d.category_id <= 2 && eligible(d, target))
    for (const d of source.slice(0, 60)) {
      const item = line(d, 1, target.spec, target.notes.join('，'))
      for (const b of beam) {
        const total = b.total + item.price_cents,
          times = b.counts[d.id] || 0
        if ((p.limit && total > p.limit) || (d.stock !== null && times >= d.stock)) continue
        const bonus =
          (preferred.includes(d.id) ? 130 : 0) +
          (d.id === 1
            ? 32
            : d.id === 2
              ? 24
              : d.id === 13
                ? 16
                : d.id === 15
                  ? 13
                  : d.id === 14
                    ? 0
                    : 8) -
          times * 30 -
          (avoid.includes(d.id) ? 85 : 0)
        next.push({
          lines: [...b.lines, item],
          score: b.score + bonus,
          total,
          counts: { ...b.counts, [d.id]: times + 1 },
        })
      }
    }
    if (!next.length) return
    const cheap = (a, b) => a.total - b.total || b.score - a.score
    next.sort(cheap)
    beam = next.slice(0, 12)
    if (!p.cheap) beam.push(...next.sort((a, b) => b.score - a.score || a.total - b.total).slice(0, 40))
  }
  const result = beam.sort((a, b) =>
    p.cheap ? a.total - b.total || b.score - a.score : b.score - a.score || a.total - b.total,
  )[0]
  return result?.lines
}
const hint = ['两个人 35 元配饮料', '推荐一碗不辣的面', '一碗热干面加卤蛋']
const say = (message, actions = hint) => ({ message, actions })
export function meal(q, menu, ctx = {}, suggestion) {
  const hits = matches(q, menu),
    available = menu.items.filter((d) => !d.sold_out)
  const chosen = hits.filter((h) => !h.neg),
    prev = listInput(ctx.lines, menu)
  const changed =
    /换|改成|改为|调整|加一|再来|再要|加个|再加|来个|减[掉一]|删除|去掉|取消|也要|移除|别放|不要|不放|加上|只要|少油|少盐|不要了|都要|都改|便宜点|放宽预算|不加|大份|小份|标准份|去葱|不要葱|少辣|加大|煮软/.test(
      q,
    )
  const explicitAddition =
    /^(?:请|麻烦|帮我|给我|那|我想)*(?:再|加|添|另加|也要|还要|多|外加|把|去掉|减|换|改|不要|不放|删除|取消|只要|移除)/.test(
      q,
    )
  const tweaks =
    chosen.length === 1 &&
    prev.some((l) => chosen[0].dish.id === l.menu_item_id) &&
    !chosen[0].qty &&
    changed
  const more =
    prev.length > 0 &&
    ((!chosen.length && changed) ||
      explicitAddition ||
      tweaks ||
      /换|改成|改为|换掉|删掉|不要了/.test(q)) &&
    !/重新|重来|另外点|从头/.test(q)
  const p = preferences(q, more ? ctx.prefs : null, hits)
  const split = groupRules(q, p, more, ctx)
  const strict = !!(
    split.some((v) => v.veg || v.noPork || v.noBeef || v.noFish || v.noSesame || v.noEgg) ||
    p.veg ||
    p.noPork ||
    p.noBeef ||
    p.noEgg ||
    p.noFish ||
    p.noSesame ||
    p.noWine ||
    p.noSoy
  )
  const caution = strict ? ' 按菜单标注筛选，汤底、酱料及共用厨具请向店员确认。' : ''
  const find = (id) => menu.items.find((d) => d.id === id)
  if (/过敏|致敏|过敏原|不耐受|忌口严重|医嘱|孕妇|糖尿病|减肥|血糖|能治|降压/.test(q))
    return say(
      '菜单只列部分配料，无法核实过敏原、交叉接触或个人饮食安全。请先让店员核对原料和制作环境，暂不为您配餐。',
      ['查看菜单配料', '我的订单'],
    )
  if (!menu.open) return say('门店已暂停接单。您可以浏览菜单或查看之前的订单。', ['我的订单'])
  if (!p.who || p.limit < 0 || p.limit > 9999999 || chosen.some((h) => h.qty === -1))
    return say('请一次告诉我 1 到 12 人的需求。单项数量请填 1 到 30 份。')
  if (
    /^(?:这|那|刚才|上面|餐篮|购物车).{0,8}(?:多少|总价|合计|价格|几块)/.test(q) &&
    prev.length &&
    !hits.length
  )
    return say(
      '按当前菜单重新计算，这份搭配的餐品小计是 ' + yuan(sum(prev)) + '，尚未扣除生日券和积分。',
      ['换一套', '再加一杯豆浆', '去结算'],
    )
  if (
    /多少钱|价钱|价格|多贵|几块|有什么|配料|原料|含有|里面有|放的什么|有什么区别|辣吗|辣不辣|有没有|卖完|还有吗|是啥|是什么|介绍一下|几钱|有哪些|卖什么|看看菜单|介绍.{0,8}菜单|菜单上|全菜单|随便看看/.test(
      q,
    ) &&
    !changed &&
    chosen.length < 2 &&
    !chosen.some((h) => h.qty)
  ) {
    const list = chosen.length
      ? chosen.map((h) => h.dish)
      : menu.items.filter((d) =>
          /饮料|喝的|饮品/.test(q)
            ? d.category_id === 4
            : /小吃|小食/.test(q)
              ? d.category_id === 3
              : true,
        )
    return {
      ...say(
        list
          .slice(0, 8)
          .map(
            (d) =>
              d.name +
              ' ' +
              yuan(d.price_cents) +
              '，' +
              d.description +
              (d.sold_out ? '（已售罄）' : ''),
          )
          .join('\n') + (list.length > 8 ? '\n到菜单可查看其余 ' + (list.length - 8) + ' 款。' : ''),
        list
          .filter((d) => !d.sold_out)
          .slice(0, 3)
          .map((d) => '来一份' + d.name),
      ),
      open: 'menu',
    }
  }
  if (!available.length) return say('今天的餐品暂时都已售罄，请问问店员什么时候补货。', [])
  const unknown = outside(q, menu)
  if (unknown)
    return say(
      '现有菜单里没找到“' + unknown + '”。可以点下方的在售餐品，或说说想吃什么口味。',
      available
        .filter((i) =>
          /奶茶|可乐|雪碧|咖啡|牛奶|果汁/.test(unknown) ? i.category_id === 4 : i.category_id <= 2,
        )
        .slice(0, 3)
        .map((i) => '来一份' + i.name),
    )
  if (/牛肉面/.test(q) && !hits.length && !/汤|拌/.test(q))
    return say(
      '您想吃牛肉拌面还是牛肉汤面？',
      available.filter((d) => /牛肉.*面/.test(d.name)).map((d) => '来一碗' + d.name),
    )
  const alternatives = available
    .filter((d) => eligible(d, p) && d.category_id <= 2)
    .slice(0, 3)
    .map((d) => '来一份' + d.name)
  const shift = q.match(
    /换成|换为|换作|改为|改成|改点|替换成|换到|换(?=一?碗|一?份|一?杯|豆浆|酸梅|热干|鱼籽)/,
  )
  const swapping = more && shift && chosen.some((h) => h.index > shift.index)
  const next = swapping ? chosen.filter((h) => h.index > shift.index) : chosen
  const avoid = /换一[套种组个碗]|换另一|换换|换个|换口味|其他搭配|别的|便宜点/.test(q)
  const addon = /^再|^加|^还要|^多|^也要|^给我加|^另加/.test(q)
  let lines = more && !avoid ? prev.map((l) => ({ ...l })) : []
  if ((!more || avoid) && !chosen.length && /^(?:只要|加)?(?:一|1)?(?:杯|份)?饮[品料]$/.test(q))
    q = '推荐饮品'
  if (/不要饮[料品]|去掉饮[料品]/.test(q))
    lines = lines.filter((l) => find(l.menu_item_id).category_id !== 4)
  if (/只要/.test(q) && chosen.length) lines = []
  for (const h of hits.filter((h) => h.neg)) lines = lines.filter((l) => l.menu_item_id !== h.dish.id)
  if (swapping) {
    const before = chosen.filter((h) => h.index < shift.index)
    const d = next[0].dish
    const pos = lines.findIndex((l) =>
      before.length
        ? before.some((h) => h.dish.id === l.menu_item_id)
        : d.category_id <= 2
          ? find(l.menu_item_id).category_id <= 2
          : find(l.menu_item_id).category_id === d.category_id,
    )
    if (pos < 0) return say('这份搭配里没找到要换的那一项，请告诉我原菜名和新菜名。', alternatives)
    const [orig] = lines.splice(pos, 1)
    next[0].qty ||= orig.quantity
    next[0].original = orig
  }
  if (more && !next.length && !avoid) {
    const qty = count(extract(q, '(?:改成|只要|都要|都改成|换成|改为)', '份|碗|杯|个'))
    lines = lines.map((l) => {
      const d = find(l.menu_item_id),
        newNotes = new Set([...l.note.split('，').filter(Boolean), ...noteFor(q)])
      if (p.mild) newNotes.delete('微辣')
      return line(d, qty || l.quantity, specFor(q) || l.spec, [...newNotes].join('，'))
    })
  }
  for (const h of next) {
    const d = h.dish
    if (d.sold_out) return say(d.name + '已经售罄，换个口味试试。', alternatives)
    if (!obey(d, p))
      return say(d.name + '和您刚才的口味或忌口有冲突，我先不加。' + caution, alternatives)
    const portions = h.qty || 1
    const spec =
      specFor(h.before) ||
      specFor(h.after.split(/[,，、和再]/)[0]) ||
      h.original?.spec ||
      (next.length === 1 || /都/.test(q) ? p.spec : '标准')
    const notes = (
      next.length > 1 && !/都/.test(q) && !p.mild
        ? noteFor((h === next[0] ? h.before : '') + h.after)
        : p.notes
    ).join('，')
    if (more && !swapping && !addon && lines.some((x) => x.menu_item_id === d.id)) {
      lines = lines.flatMap((l) =>
        l.menu_item_id === d.id ? [line(d, h.qty || l.quantity, spec || l.spec, notes || l.note)] : [l],
      )
    } else lines.push(line(d, portions, spec || '标准', notes || h.original?.note || ''))
  }
  const auto =
    avoid ||
    (!more &&
      (!chosen.length ||
        !!people(q) ||
        (!!p.drink && !chosen.some((i) => i.dish.category_id === 4)) ||
        p.snack ||
        /配一套|搭配|套餐/.test(q))) ||
    (more && /加(?:点|上)?饮[料品]/.test(q))
  const suggested = menu.items.find((i) => suggestion?.ids?.includes(i.id))
  const drinkOnly =
    /只.{0,2}(?:喝|饮料|饮品)|来点喝的|推荐.{0,3}(?:喝|饮品|饮料)|想喝点|喝点什么|口渴|饮料|饮品|热饮|凉饮|冷饮|酸酸甜甜|甜的喝/.test(
      q,
    ) && !/(?:配|加|带|含).{0,2}饮|搭配|套餐|面|吃的|一起|不要饮/.test(q)
  const extraOnly =
    /只要小吃|来份小食|小吃|推荐小食|小食推荐|想吃点酥脆|当零嘴/.test(q) && !/配|套餐|面/.test(q)
  if (
    auto &&
    !next.length &&
    (drinkOnly ||
      extraOnly ||
      (suggested?.category_id > 2 &&
        !/面|主食|正餐|清淡|套餐|搭配|推荐一碗|早餐|午餐|晚饭/.test(q) &&
        !people(q)))
  ) {
    const category = drinkOnly ? 4 : extraOnly ? 3 : suggested.category_id
    const qty = count(extract(q, '', '(?:杯|份|个|瓶)')) || p.who
    const candidates = available.filter(
      (i) =>
        i.category_id === category &&
        eligible(i, p) &&
        (i.stock === null || i.stock >= qty) &&
        (!p.limit || i.price_cents * qty <= p.limit),
    )
    const d =
      candidates.find((i) => i.id === suggested?.id) ||
      candidates.sort((a, b) => a.price_cents - b.price_cents)[0]
    if (!d)
      return say('目前没有同时满足数量、口味和预算的' + (category === 4 ? '饮品' : '小食') + '。', [
        '查看菜单配料',
        '换个搭配',
      ])
    lines = [line(d, qty)]
    p.who = qty
  } else if (auto) {
    const avoidIds = avoid ? prev.map((l) => l.menu_item_id) : []
    const result = optimize(menu.items, p, lines, avoidIds, suggestion?.ids, split)
    if (!result?.length) {
      const min = p.limit
        ? optimize(menu.items, { ...p, cheap: true, limit: 0 }, lines, [], [], split)
        : null
      if (min?.length && sum(min) > p.limit)
        return say(
          '按这份要求，需要至少 ' +
            yuan(sum(min)) +
            '，会超出 ' +
            yuan(p.limit) +
            ' 的预算。可以减少配餐或调整预算。',
          [
            (p.who || 1) + '人省钱搭配',
            p.who + '人预算' + sum(min) / 100 + '元' + (p.drink ? '配饮料' : ''),
            '查看菜单配料',
          ],
        )
      return say('目前在售的餐品凑不齐这个组合。请换个搭配或询问店员。' + caution, alternatives)
    }
    lines = result
  }
  lines = merge(splitSizes(q, lines, menu.items))
  if (!lines.length) return { ...say('已从方案里移除。还想点点什么？'), clear: true }
  const used = {}
  for (const l of lines) {
    const d = find(l.menu_item_id)
    used[d.id] = (used[d.id] || 0) + l.quantity
    if (d.sold_out || !obey(d, p))
      return say(d.name + '与目前的要求或供应情况不符，试试其他搭配。' + caution, alternatives)
    if (d.stock !== null && d.stock < used[d.id])
      return say(d.name + '仅剩 ' + d.stock + ' 份，我还没改动餐篮。', alternatives)
    if (l.quantity > 99 || l.note.length > 50) return say('数量或备注太长了，请拆开说。')
  }
  const total = sum(lines)
  if (p.limit && total > p.limit)
    return say(
      '改后合计 ' +
        yuan(total) +
        '，超出原预算 ' +
        yuan(total - p.limit) +
        '。先不变动，您可以放宽预算或换个菜。',
      ['放宽预算', '换一套便宜点的'],
    )
  let message =
    (auto ? '给 ' + p.who + ' 人配了这一套' : more ? '搭配已调整' : '按您的要求配好了') +
    '，共 ' +
    yuan(total) +
    '。' +
    (p.limit ? '预算还剩 ' + yuan(p.limit - total) + '。' : '')
  if (auto && !next.length && lines.length)
    message +=
      '\n' +
      [
        ...new Set(
          lines.slice(0, 3).map((l) => find(l.menu_item_id).description.split('·').at(-1).trim()),
        ),
      ].join('，') +
      '。'
  return {
    message: message + caution,
    lines,
    prefs: p,
    total,
    actions: ['换一套', '不要葱', '都改大份', '再加一杯豆浆'],
    open: 'cart',
  }
}
