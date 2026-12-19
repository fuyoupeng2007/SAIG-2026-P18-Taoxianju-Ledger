import { complianceGuard } from './compliance.js'
export const clean = (s) => {
  const canonical = s.normalize('NFKC'),
    masked = canonical.replace(
      /https?:\/\/\S+|www\.\S+|[\w.-]+@[\w.-]+|(?:[0-9一二三四五六七八九零〇幺][ ().+，,、-]*){5,}|(?:微信号?|电话|住址|身份证|手机|收货地址|订单号)[:：]?\S+/giu,
      '〔已隐藏〕',
    )
  return canonical === masked ? s : masked
}
export const validateReply = (reply, check) => {
  const normalized = reply.normalize('NFKC')
  const compact = normalized.replace(/[\s\p{Cf}\p{P}]/gu, '')
  check(complianceGuard(reply), 'WORDS')
  check(
    clean(normalized) === normalized &&
      !/(?:[0-9零〇幺一二三四五六七八九]{5,}|https?|www|微信|电话是|联系方式|手机号|身份证|住址|地址|订单号|已隐藏|[\p{Script=Han}]{2,}(?:路|街|巷|小区|大厦)[零一二三四五六七八九十\d]+(?:号|栋|单元|室))/iu.test(
        compact,
      ) &&
      !normalized.includes('@'),
    'PRIVACY',
  )
  check(
    !/(给个|给我|求|麻烦|换|改成|点个|返现|送|刷|删|来个|给您).{0,8}(?:好评|五星|5星|差评)|好评.{0,6}(返|送|优惠|红包)|删掉差评|返现/u.test(
      compact,
    ),
    'UNSAFE',
  )
}
export const maskReview = (l) =>
  clean(l).replace(
    /(?:[A-Za-z0-9._%+-]{4,}|[0-9]{3,}|[\p{Script=Han}]{2,}(?:路|街|巷)\d+号)/gu,
    '〔已隐藏〕',
  )
