import { number } from '../../shared/ledger.js'
import { normalizeSpeech } from '../../shared/normalize.js'

// Preserve the 30-day demonstration's original parser and add local shop expenses.
const counts = '[零一二两三四五六七八九十百千0-9]+(?:[.点][零一二三四五六七八九0-9]{1,2})?'
const fixed =
  '房租|租金|物业费|水电费|水费|电费|燃气费|天然气费|煤气费|宽带费|网费|工资|人工费|配送费|运费|维修费|清洁费|保洁费|包装费|停车费|打包费|摊位费|服务费|平台费'
const fee = new RegExp(
  '^(?:今天|今日)?(?:交了?|缴了?|付了?|支付了?|花了?|支出|扣了?|记一笔)?(' +
    fixed +
    ')(?:支出|付了?|交了?|花了?|共计?|合计|一共|是)?(' +
    counts +
    ')(?:块钱?|元)(?:整)?$',
)
const extras =
  '餐巾纸|纸巾|一次性筷子|筷子|打包盒|包装盒|打包袋|塑料袋|餐盒|纸杯|辣椒油|辣椒|香菜|食用油|酱油|大葱|生姜|大蒜|酱料|醋|盐|食盐|生菜|豆芽|料酒|食材|围裙|毛巾|鸡肉|排骨|黄瓜|黑豆|香菇|茶叶|糯米|桂花|乌梅|冰糖|馄饨皮|洗洁精|调味料'
const purchase = new RegExp(
  '^(?:今天|今日)?(?:进货|进了?|买了?|采购了?|购入)(' +
    counts +
    ')(斤|公斤|千克|个|件|袋|包|箱|双|瓶|桶|卷|份)(' +
    extras +
    ')(?:花了?|共计?|合计|一共|用了?|付了?|总共|总价|单价|每(?:个|件|双|瓶|桶|箱|份|包|卷|斤|公斤|千克|袋))?(' +
    counts +
    ')(?:块钱?|元)$',
)
function expense(goods, amount, quantity = 1, unit = '笔') {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999) return
  const cents = Math.round(amount * 100)
  if (!Number.isSafeInteger(cents) || cents < 1 || cents > 99999999) return
  return { goods, quantity, unit, amount_cents: -cents }
}
export function parse(s, items) {
  if (typeof s !== 'string') return
  const q = normalizeSpeech(s)
    .replace(
      /([零一二两三四五六七八九十百千0-9]+)晚(?=热干|招牌|牛肉|鱼籽|炸酱|青菜|鸡丝|清汤|面条|$)/g,
      '$1碗',
    )
    .replace(/([零一二两三四五六七八九十百千0-9]+)金(?=面粉|面条|青菜|牛肉|猪肉)/g, '$1斤')
    .replace(/(?:卖出去了|卖掉了|卖出去|卖掉|销售了|售卖了|卖了一共|一共卖了|总共卖了)/g, '卖了')
    .replace(/(?:进货了|购进了|买入了|进了货)/g, '进了')
    .replace(/(?:实际收款|实收|共收了|一共收了)/g, '收了')
    .replace(/元钱/g, '元')
    .replace(/([零一二两三四五六七八九十百千0-9]+)块半$/, '$1点五元')
    .replace(/[\s。，,!！]/g, '')
    .replace(/^(?:麻烦|帮我|请)?(?:记一笔|记一下|记账|记下)[:]?/, '')
    .replace(/(\d+)(?:块钱?|元)(\d)(?:毛|角)?$/, '$1.$2元')
    .replace(/(?:块钱?|元)([一二三四五六七八九0-9])(?:毛|角)?$/, '点$1元')
  if (
    /多少|几碗|几份|几斤|元几|几块|几元|多少钱|吗$|昨天|上周|上个月|明天|后天|[?？]|别记|没卖|没买|还没|不要记|不记|取消|作废|是假设|如果|退货/.test(
      q,
    )
  )
    return
  const f = q.match(fee)
  if (f) return expense(f[1], number(f[2]))
  const e = q.match(purchase)
  if (e) {
    const n = number(e[1])
    return expense(e[3], number(e[4]) * (/每|单价/.test(q) ? n : 1), n, e[2])
  }
  // A single utterance represents one entry. Never guess a missing unit or combine receipts.
  if (/[元块].*(?:元|块)/.test(q) || /半斤|斤半|一半/.test(q)) return
  const clean = q.replace(/^(?:今天|今日)/, '')
  const direct = clean.match(
    new RegExp(
      '^(收入|进账|收款|收到|收了|支出|花了|付了|营业额|进货|进货花了|卖了|卖了共)(' +
        counts +
        ')(?:元|块钱?)$',
    ),
  )
  if (direct) {
    const negative = /支出|花了|付了|进货/.test(direct[1])
    const x = expense(negative ? '其他支出' : '散单收入', number(direct[2]))
    if (x && !negative) x.amount_cents *= -1
    return x
  }
  const action = clean.match(
    /卖出了?|卖了?|售出了?|销售了?|进货了?|进了?|采购了?|买了?|购入了?|支出|收入/,
  )
  if (!action) return
  const sale = /卖|售|收入/.test(action[0])
  const rest = clean.replace(action[0], '')
  const quantity = rest.match(
    new RegExp('(' + counts + ')(公斤|千克|斤|碗|杯|份|个|袋|包|箱|瓶|桶|双|件|卷)'),
  )
  if (!quantity) {
    const cost = rest.match(
      new RegExp(
        '^(' +
          extras +
          '|面条|鱼籽|鸡蛋|青菜|牛肉|猪肉|面粉|葱花|黄豆|芝麻酱)(?:花了?|共计?|合计|一共|用了?|付了?|总共)?(' +
          counts +
          ')(?:元|块钱?)$',
      ),
    )
    return !sale && cost ? expense(cost[1], number(cost[2])) : undefined
  }
  const cash = rest.replace(quantity[0], '').match(new RegExp('(' + counts + ')(?:元|块钱?)'))
  let name = rest.replace(quantity[0], '')
  if (cash) name = name.replace(cash[0], '')
  name = name.replace(
    /(?:一共|合计|总计|总共|共计?|花了?|付了?|用了?|收了?|每(?:个|件|双|瓶|桶|箱|碗|杯|份|包|卷|斤|公斤|千克|袋)|单价|总价|块钱|元钱|是|了)/g,
    '',
  )
  const n = number(quantity[1]),
    unit = quantity[2]
  if (!Number.isInteger(n) || n < 1 || n > 9999) return
  const rate = /每|单价/.test(rest)
  if (rate && !cash) return
  const amount = cash ? number(cash[1]) * (rate ? n : 1) : 0
  if (!sale) {
    if (
      !cash ||
      !new RegExp('^(?:面条|鱼籽|鸡蛋|青菜|牛肉|猪肉|面粉|葱花|黄豆|芝麻酱|' + extras + ')$').test(
        name,
      )
    )
      return
    return expense(name, amount, n, unit)
  }
  const aliases = {
    热干面: '招牌热干面',
    豆浆: '鲜豆浆',
    炸酱面: '鱼籽炸酱面',
    面窝: '炸面窝',
    小馄饨: '鲜肉小馄饨',
    馄饨: '鲜肉小馄饨',
    鱼籽面: '鱼籽炸酱面',
  }
  const dish = items.find((d) => d.name === name) || items.find((d) => d.name === aliases[name])
  if (
    !dish ||
    (dish.category_id <= 2
      ? !/^(碗|份)$/.test(unit)
      : dish.category_id === 4
        ? !/^(杯|份|瓶)$/.test(unit)
        : !/^(个|份|件)$/.test(unit))
  )
    return
  const cents = cash ? Math.round(amount * 100) : dish.price_cents * n
  if (!Number.isSafeInteger(cents) || cents < 1 || cents > 99999999) return
  return {
    goods: dish.name,
    quantity: n,
    unit: dish.category_id <= 2 ? '碗' : unit,
    amount_cents: cents,
  }
}

// Split before compacting whitespace, so keyboard dictation and the local ASR use the same boundaries.
const stopWords =
  /别记|不要记|没卖|没买|还没|不是|取消|作废|如果|不要|昨天|昨日|明天|上周|退货|退款|不确定|不对|说错|更正|假如|没收|不算|没有|没进|[?？]/
export function segments(raw, items) {
  if (typeof raw !== 'string' || raw.length > 600) return []
  const text = normalizeSpeech(raw.replace(/[\r\n]+/g, ','))
    .replace(
      /^(?:今天|今日)?(?:请|麻烦)?(?:帮我)?(?:记账|记一下|记一笔|记下|记个账|记到日报里?)[:，,]?/,
      '',
    )
    .replace(/(?:记到|加到|写进|录入)(?:我的)?(?:今天的?)?日报(?:里面|里)?[。！!]*$/, '')
    .replace(
      /(?:上午|早上|早晨|中午|下午|晚上|早市|午市|晚市)(?=卖|进|买|收|支|交|付|售|采购)/g,
      '',
    )
    .replace(/(?:我们店|咱们店|我们|我)?(?:今天|今日)(?:一共|总共)?/g, '')
    .replace(/(卖|买|进|售出)了(?:那个|这个|嗯)/g, '$1了')
    .replace(/(块钱|元钱)(?=卖|买|进|收|支|付|交)/g, '$1,')
    .replace(
      /(?:然后呢?|接着|另外|还有|以及|再(?:又)?|又|并且|顺便|和(?=[零一二两三四五六七八九十百千0-9卖进买]))/g,
      ',',
    )
    .replace(
      /([元块钱碗份个杯斤面蛋浆汤瓜菜饨酿肉毛角])(?=卖|进货|进了|买|采购|收入|支出|交|售|购入|付了(?:房租|水|电))/g,
      '$1,',
    )
    .replace(
      /([元块钱碗份个杯斤面蛋浆汤瓜菜饨酿肉])(?=(?:招牌)?(?:热干面|牛肉汤面|牛肉拌面|鱼籽炸酱面|炸酱面|豆浆|卤蛋|青菜|面粉|面条)(?:卖|买|进|售))/g,
      '$1,',
    )
    .replace(new RegExp('([面蛋浆汤瓜饨酿肉])(?=' + counts + '(?:杯|碗|个|份))', 'g'), '$1,')
  const bits = text
    .split(/[,;。！!、]+/)
    .filter((x) => x && !/^(嗯+|啊+|那个|好的?|今天|今日)$/.test(x))
  const parts = []
  for (const bit of bits) {
    let part = bit.replace(/^(?:嗯+|呃+|那个|然后)/, '').replace(/(?:啊|吧|了哈)$/, '')
    const prev = parts.at(-1)
    if (
      prev &&
      !/[元块]/.test(prev) &&
      /^(共|合计|一共|总计|每|单价|花了|用了|付了|总共|收了|实收)/.test(part)
    ) {
      parts[parts.length - 1] += part
    } else if (
      prev &&
      !parse(prev, items) &&
      (parse(prev + part, items) || !/[零一二两三四五六七八九十百千0-9]/.test(prev)) &&
      !/[元块]/.test(prev) &&
      ((/^(?:卖|进|买|售|采购)/.test(part) && !/卖|进|买|售|采购/.test(prev)) ||
        new RegExp('^' + counts + '(?:块钱?|元)$').test(part))
    ) {
      parts[parts.length - 1] += part
    } else parts.push(part)
  }
  let prefix = ''
  return parts.map((line) => {
    let row = parse(line, items)
    if (!row && !/进|售|卖|买|收入|支出|交|付|花了|采购/.test(line)) {
      const action = prefix || '卖了'
      row = parse(action + line, items)
      if (row) line = action + line
    }
    if (stopWords.test(line)) row = undefined
    prefix = !row || row.unit === '笔' ? '' : row.amount_cents > 0 ? '卖了' : '进了'
    return { line, row }
  })
}

export function parseMany(raw, items) {
  const parts = segments(raw, items)
  if (parts.length && parts.length <= 20 && parts.every((x) => x.row))
    return parts.map((x) => x.row)
}
