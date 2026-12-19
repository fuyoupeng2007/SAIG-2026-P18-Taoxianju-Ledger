import { ratingLabel } from '../shared/rating.js'
import { complianceGuard } from '../shared/compliance.js'
export const samples = [
  [
    '好评',
    '面条很劲道',
    '这次包装很仔细',
    '分量很足吃得饱',
    '鱼籽嚼起来很香',
    '送得快还热乎',
    '酱汁拌匀很好吃',
    '卤蛋很入味',
    '热干面口感不错',
    '店员很耐心',
    '汤面清爽可口',
    '这次没有漏汤，很满意',
    '豆浆打包很严实',
    '收到的面很新鲜',
    '味道合口，愿意再来',
    '家人都喜欢这碗面',
    '鱼籽量足，拌着香',
    '送达准时，面很热',
    '面条软硬正好',
    '辣度刚好，很满意',
    '按备注去了葱，谢谢',
  ],
  [
    '中评',
    '味道一般',
    '配送速度还行',
    '今天点了两碗面',
    '分量中规中矩',
    '口味偏淡一点',
    '希望下次酱汁分开',
    '如果能有小碗就好了',
    '包装普通',
    '面条略软',
    '豆浆甜度适中',
    '送到时有点温',
    '份量还可以',
    '建议多放些葱花',
    '下次想尝汤面',
    '没什么特别的',
  ],
  [
    '差评',
    '漏送了一份卤蛋',
    '面已经凉了',
    '汤都洒了',
    '等了一个小时才到',
    '包装袋破了',
    '面条坨了拌不开',
    '口味太咸了',
    '少给了一杯豆浆',
    '备注不要辣还是放了',
    '送错了餐品',
    '分量太少没吃饱',
    '配送超时很久',
    '吃到异物，失望',
    '酱料盒漏了',
    '面条没熟',
  ],
].flatMap(([label, ...lines]) => lines.map((content) => ({ label, content })))
export function classify(text) {
  const s = text.replace(/没有漏汤|没漏汤|不太咸|不慢|不差|不难吃|没少给/g, '')
  if (
    /失望|差评|不满意|不好吃|不新鲜|难吃|太[咸辣油少甜硬软贵淡]|少给|漏[送放发了汤]|没[给熟放收到]|缺餐|错[单餐了]|凉了|冷了|洒|撒了|破了|坨|迟到|超时|等了|太慢|异物|不卫生|拉肚子|恶心|投诉|还是放|没按|糟糕|态度差|变质|发酸|差劲|糊了|慢死|不好|很差|很慢|漏掉|少了|没送|迟了|一星/.test(
      s,
    )
  )
    return '差评'
  if (/一般|还行|中规中矩|略|普通|建议|希望|还可以|有点|偏淡|凑合/.test(s))
    return '中评'
  return /喜欢|满意|好吃|很香|着香|入味|可口|劲道|量足|很足|仔细|不错|耐心|严实|新鲜|再来|快|热乎|准时|正好|刚好|谢谢|很热|好评|好喝|棒|赞|推荐|美味|好香|很不错/.test(
    s,
  )
    ? '好评'
    : '中评'
}
const topics = [
  [
    /异物|卫生|变质|没熟|拉肚子|发酸/,
    '出品检查',
    '出品状态',
    '请通过订单页联系门店，我们会核对当班原料和制作记录，优先处理。',
  ],
  [
    /漏送|少给|没给|缺餐|送错|漏发|少了|没送/,
    '漏送错送',
    '餐品核对',
    '请从订单页联系我们核对明细，方便尽快处理缺漏或错送。',
  ],
  [
    /包装|漏|洒|撒了|破了|打包/,
    '打包',
    '包装和封口',
    '我们会复查盒盖与封袋步骤，也请通过订单页联系门店处理。',
  ],
  [
    /备注|葱|放了/,
    '备注',
    '点餐备注',
    '我们会把忌口备注放在出餐检查项里，打包前再核对。',
  ],
  [
    /凉|冷|迟|等|慢|送达|配送|热乎|超时|送得/,
    '时效',
    '送达时的餐品状态',
    '我们会核对出餐和交接时间，也会检查保温包装。',
  ],
  [
    /分量|份量|碗|量足/,
    '分量',
    '这一份的分量',
    '我们会按份量标准重新核对称量和装碗。',
  ],
  [
    /酱|辣|盐|咸|甜|口味|淡/,
    '调味',
    '调味轻重',
    '我们会复核酱汁用量，您也可以在点单时备注口味。',
  ],
  [
    /面|劲道|坨/,
    '面条',
    '面条口感',
    '我们会检查煮面时间和沥水步骤，减少面条粘连。',
  ],
  [
    /豆浆|卤蛋|鱼籽/,
    '配料',
    '配料的口感',
    '我们会重新检查配料的用量和出品状态。',
  ],
  [
    /./,
    '服务',
    '这次用餐体验',
    '烦请通过订单页告诉我们具体情况，便于当班店员跟进。',
  ],
]
export function draft(text, style = 0, stars = null) {
  const label =
      stars == null ? classify(text) : ratingLabel(stars),
    [, topic, focus, action] =
      topics.find((x) => x[0].test(text)) || topics.at(-1)
  let reply =
    label === '差评'
      ? '抱歉，' + focus + '让您失望了。' + action
      : label === '好评'
        ? '谢谢您对' +
          focus +
          '的认可！' +
          ({
            面条: '下回也给您现煮现拌。',
            调味: '下次想换换浓淡，也欢迎留言。',
            打包: '每次出餐我们都会留意封口。',
            时效: '面趁热拌开，吃着更香。',
            分量: '能吃得舒心，我们也高兴。',
          }[topic] || '欢迎下次再来吃面。')
        : '谢谢您说说' +
          focus +
          '。' +
          (topic === '服务' ? '如有想调整的地方，欢迎在订单里留言。' : action)
  if (style === 1) reply = '您好，' + reply + ' — 陶仙居当班掌柜'
  if (!complianceGuard(reply)) throw Error('blocked')
  return { label, topic, reply }
}
export default function Reviews({
  app,
  db,
  all,
  one,
  run,
  check,
  transaction,
}) {
  for (const col of [
    'sample INTEGER DEFAULT 0',
    'sent_at INTEGER',
    'created_at INTEGER',
    'stars INTEGER CHECK(stars BETWEEN 1 AND 5)',
  ]) {
    if (
      !all('PRAGMA table_info(reviews)').some(
        (x) => x.name === col.split(' ')[0],
      )
    )
      db.exec('ALTER TABLE reviews ADD COLUMN ' + col)
  }
  if (!one('SELECT id FROM reviews WHERE sample=1'))
    transaction(() => {
      for (let i = 0; i < samples.length; i++)
        run(
          'INSERT INTO reviews(content,sample,created_at) VALUES(?,1,?)',
          samples[(i * 17) % 50].content,
          Date.now(),
        )
    })
  const list = () =>
    all(
      'SELECT id,content,sample,sent_at,reply,stars FROM reviews ORDER BY id DESC',
    ).map((x) => ({
      ...x,
      stars: x.stars ?? { 好评: 5, 中评: 3, 差评: 1 }[classify(x.content)],
      manual: x.stars !== null,
      options: [draft(x.content, 0, x.stars), draft(x.content, 1, x.stars)],
    }))
  app.patch('/api/feedback/:id/stars', (req, res) => {
    const stars = req.body.stars
    check(
      stars === null || (Number.isInteger(stars) && stars >= 1 && stars <= 5),
      'STARS',
    )
    check(
      run(
        'UPDATE reviews SET stars=? WHERE id=? AND sent_at IS NULL',
        stars,
        Number(req.params.id),
      ).changes,
      'SENT',
      409,
    )
    res.json(list())
  })
  app.get('/api/feedback', (_, res) => res.json(list()))
  app.post('/api/feedback', (req, res) => {
    const { lines } = req.body
    check(Array.isArray(lines) && lines.length && lines.length <= 100)
    transaction(() => {
      for (let line of lines) {
        check(
          typeof line === 'string' &&
            line.trim() &&
            line.length <= 300 &&
            complianceGuard(line),
        )
        line = line.replace(
          /(?:https?:\/\/|www\.)\S+|[a-z\d_.@-]{4,}|[0-9０-９]{3,}/gi,
          '〔已隐藏〕',
        )
        run(
          'INSERT INTO reviews(content,created_at) VALUES(?,?)',
          line,
          Date.now(),
        )
      }
    })
    res.json(list())
  })
  app.post('/api/feedback/:id/confirm', (req, res) => {
    const { confirmed, style, reply } = req.body
    check(confirmed === true && [0, 1].includes(style), 'CONFIRM', 403)
    const row = one('SELECT * FROM reviews WHERE id=?', Number(req.params.id))
    check(row, 'NOT_FOUND', 404)
    check(!row.sent_at, 'SENT', 409)
    check(
      typeof reply === 'string' &&
        reply.trim().length > 0 &&
        reply.length <= 300,
      'INVALID_REPLY',
    )
    const compact = reply
      .normalize('NFKC')
      .replace(/[\s\p{Cf}_.（）()、。·，,-]/gu, '')
    check(
      complianceGuard(reply) &&
        !/(?:[0-9零〇幺一二三四五六七八九]{5,}|https?:|www|@|微信号|加微信|电话是|联系方式[:：]|手机号|身份证|住址|收货地址|订单号|[\p{Script=Han}]{2,}(?:路|街|巷)\d+号|〔已隐藏〕)/iu.test(
          compact,
        ),
      'PRIVACY',
    )
    check(
      !/(给个|给我|求|麻烦|换|改成|点个|返现|送|刷|删|来个|给您).{0,8}(?:好评|五星|5星|差评)|好评.{0,6}(返|送|优惠|红包)|删掉差评|返现/u.test(
        compact,
      ),
      'UNSAFE',
    )
    check(
      run(
        'UPDATE reviews SET reply=?,sent_at=? WHERE id=? AND sent_at IS NULL',
        reply.trim(),
        Date.now(),
        row.id,
      ).changes,
      'SENT',
      409,
    )
    res.json(list())
  })
}
