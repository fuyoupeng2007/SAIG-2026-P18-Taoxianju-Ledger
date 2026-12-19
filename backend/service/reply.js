import { draft } from '../Reviews.js'
import { complianceGuard } from '../../shared/compliance.js'

const subjects = [
  '鱼籽炸酱面',
  '热干面',
  '牛肉汤面',
  '牛肉拌面',
  '青菜汤面',
  '卤蛋',
  '馄饨',
  '素拌面',
  '鸡蛋面',
  '豆浆',
  '酸梅汤',
  '米酒糊',
  '面窝',
  '鱼籽',
  '芝麻酱',
  '面条',
  '葱花',
  '酱汁',
]
const problems = [
  [
    /异物|变质|发酸|卫生|没熟|不舒服|肚子/,
    '出品状况',
    '这次的出品让您担心了。',
    '我们会核对这份餐的原料和制作记录，请先联系店员说明情况。',
    /出品|食材|原料|制作|异物/,
  ],
  [
    /漏送|少给|错了餐|漏发|错餐|错单|没有给|没送|没收到/,
    '漏送错送',
    '这次餐品没配齐或配错了。',
    '我们会按这单的小票逐件核对装袋记录，请告诉店员缺了哪一份。',
    /配餐|小票|漏|没.{0,2}齐|错|核对/,
  ],
  [
    /漏|洒|撒了|袋.{0,3}破|破了|湿了|包装差/,
    '打包',
    '打包没封好，给您添麻烦了。',
    '我们会检查汤盒卡扣和袋底，装袋前再核对封口。',
    /包装|打包|洒|漏|汤|封[口袋]|袋/,
  ],
  [
    /等了|太慢|迟到|超时|等.{0,4}久|速度慢/,
    '等候',
    '让您等久了。',
    '我们会核对接单和出餐时间，看看哪一步耽误了。',
    /等|久|慢|迟|出餐|时间/,
  ],
  [
    /凉了|冷了|有点温|不够热|太烫|温度.{0,4}低/,
    '温度',
    '这次的温度没让您满意。',
    '我们会核对出餐到取餐的间隔，并检查打包保温。',
    /温|凉|冷|烫|热/,
  ],
  [
    /备注没|没按|还是放|不要.{0,3}却|忘.{0,3}备注/,
    '备注',
    '没照顾好您的口味备注。',
    '我们会在出餐前对着小票再检查一遍备注。',
    /备注|忌口|口味|放葱|不要辣/,
  ],
  [
    /太咸|太辣|太油|太甜|偏咸|味淡|寡淡|口味偏/,
    '调味',
    '这次调味没合您的口味。',
    '我们会复核酱料的分量，您也可以在点单时备注想要的浓淡。',
    /酱|调味|油|甜|咸|口味|辣|淡/,
  ],
  [
    /分量.{0,3}少|太少|没吃饱/,
    '分量',
    '这一份没让您吃舒心。',
    '我们会核对称量和装碗的分量。',
    /分量|份量|称|少/,
  ],
  [
    /坨|太软|太硬|粘|黏/,
    '面条状态',
    '面条的口感不合适。',
    '店里会再检查煮面和沥水的时间。',
    /面|团|煮|口感/,
  ],
]
export function personalized(row, stars) {
  const s = row.content
  const base = draft(s, 0, stars),
    style = draft(s, 1, stars)
  const item = subjects.find((i) => s.includes(i)) || ''
  const problem = problems.find((x) =>
    x[0].test(s.replace(/没有漏汤|没漏汤|不太咸|没少给|没漏|没有洒|不慢|没有异物/g, '')),
  )
  const simple = (topic, a, b, anchor) => ({
    options: [
      { ...base, topic, reply: a },
      { ...style, topic, reply: b },
    ],
    anchor,
  })
  if (problem && (stars < 5 || /但是|不过|有点|可惜|就是/.test(s))) {
    const [, topic, issue, fix, anchor] = problem
    const prefix = item ? '您提到的' + item + '我们会留意。' : ''
    const main =
      topic === '打包' && /汤.{0,2}洒|洒.{0,2}汤|漏汤/.test(s)
        ? '汤洒出来，给您添麻烦了。'
        : topic === '漏送错送'
          ? /错/.test(s)
            ? '这次送错了餐品。'
            : item
              ? '这次漏送了' + item + '。'
              : issue
          : issue
    const action =
      topic === '打包' && !/汤|馄饨/.test(s) ? '我们会重新检查打包袋和封口，装好后再核对一遍。' : fix
    return simple(
      topic,
      '抱歉，' + main + action,
      '实在不好意思，' + main + prefix + action.replace('我们会', '店里会'),
      anchor,
    )
  }
  if (stars === 5 && item) {
    const phrase = /芝麻酱|酱香|拌匀/.test(s)
      ? '酱香合口'
      : /劲道|有嚼劲/.test(s)
        ? '面条的软硬合口'
        : /还热|热乎/.test(s)
          ? '到手还热乎'
          : /入味/.test(s)
            ? '味道入得足'
            : '味道合口'
    return simple(
      base.topic,
      '谢谢您喜欢' + item + '！' + phrase + '，我们也很开心。欢迎下回来坐坐。',
      '听您说' + item + '合口，真高兴！谢谢您专门留句话，下回见。',
      new RegExp(item),
    )
  }
  if (base.label === '中评' && item) {
    return simple(
      base.topic,
      '谢谢您说说' + item + '的感受。下次有想调整的地方，可以直接写在点单备注里。',
      '谢谢您给' + item + '提意见。我们会和当班师傅一起看看哪里还能改进。',
      new RegExp(item),
    )
  }
  return { options: [base, style], anchor: null }
}
export function validText(reply, entry) {
  if (
    typeof reply !== 'string' ||
    reply.length < 8 ||
    reply.length > 96 ||
    !complianceGuard(reply) ||
    !/[。！？!]$/.test(reply)
  )
    return false
  if (
    /申请|退款|已处理|已经|已为您|一定|保证|免单|赔偿|赠|好评|星级|[a-zA-Z0-9¥￥]|优惠|补偿|代金|送您|补发|下次免费|红包|私信|医疗|健康|食品安全|温度适中|没问题|没有问题|没错|误会|\n|[:：]|微信|外卖平台|支持我们|手动|指令/.test(
      reply,
    )
  )
    return false
  if (entry.anchor && !entry.anchor.test(reply)) return false
  if (entry.stars <= 2 && !/抱歉|对不起|歉意|不好意思|实在对不住|对不住|遗憾/.test(reply)) return false
  if (entry.stars === 5 && !/谢|高兴|开心|荣幸/.test(reply)) return false
  if (entry.stars <= 2 && !/查|核对|改进|留意|复核|处理|调整|反馈|跟进|检查/.test(reply)) return false
  return true
}
