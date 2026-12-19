import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleHelp,
  Clock3,
  Gift,
  Heart,
  MessageCircle,
  Minus,
  Plus,
  ReceiptText,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  Undo2,
  Utensils,
  X,
} from 'lucide-react'
import { drinkTotal, passCost } from '../../../shared/club.js'
import { ratingLabel, ratingGuide } from '../../../shared/rating.js'
import { dishSeconds, durationText, cookSeconds } from '../../../shared/cooking.js'
import { hasSize } from '../../../shared/menu.js'
import {
  api,
  Blank,
  checkLines,
  code,
  count,
  Counter,
  dishLine,
  get,
  modeLabel,
  now,
  pic,
  put,
  Sheet,
  stageLabel,
  stages,
  Stars,
  status,
  tableNo,
  time,
  titleLine,
  to,
  total,
  unitPrice,
  useShop,
  yuan,
  type Voucher,
  type Dish,
  type Draft,
  type Line,
  type Order,
} from './state'

export function Cooking({ order }: { order: Order }) {
  const [clock, tick] = useState(now)
  useEffect(() => {
    if (!order.auto_ready || order.stage !== 'preparing') return
    const timer = window.setInterval(() => tick(now()), 250)
    return () => window.clearInterval(timer)
  }, [order.auto_ready, order.stage])
  if (!order.auto_ready || order.stage !== 'preparing') return null
  const duration = Math.max(1, Math.round((order.auto_ready - order.received_at) / 1000))
  const left = Math.max(0, Math.ceil((order.auto_ready - clock) / 1000))
  return (
    <div className="cookbar">
      <div className="row between">
        <b>已自动接单 · 制作中</b>
        <b>{left ? '剩 ' + durationText(left) : '即将出餐'}</b>
      </div>
      <progress aria-label="制作进度" value={Math.max(0, duration - left)} max={duration} />
    </div>
  )
}
function Collection({ order: o }: { order: Order }) {
  const { info, busy, run, toast } = useShop()
  if (!info.trial || !o.auto_ready || o.stage !== 'ready') return null
  return (
    <div className="pickup-card">
      <b>请凭取餐号 {o.pickup} 取餐</b>
      <button
        className="primary full"
        disabled={busy}
        onClick={() =>
          run(async () => {
            await api('order/' + o.id + '/pickup', { simulate: !o.paid, cents: o.charged })
            toast('取餐号 ' + o.pickup + ' · 已完成')
          })
        }
      >
        {o.paid ? '确认已取餐' : '模拟付款并取餐 · ' + yuan(o.charged)}
      </button>
      {!o.paid && <small>试用演示，只记录模拟收款，不扣真钱。</small>}
    </div>
  )
}
function DishEditor({ dish, index, close }: { dish: Dish; index?: number; close: () => void }) {
  const { cart, updateCart, toast, pending } = useShop(),
    original = index === undefined ? null : cart[index]
  const [spec, size] = useState<Line['spec']>(original?.spec || '标准'),
    [qty, how] = useState(original?.quantity || 1),
    [note, remark] = useState(original?.note || '')
  const limit = Math.min(
    99,
    (dish.stock ?? 1000) - count(cart, dish.id) + (original?.quantity || 0),
  )
  const notes =
    dish.category_id === 4
      ? ['不要冰', '少冰', '打包']
      : ['不要葱', '不要辣', '少盐', '少油', '酱料分开', '煮软一点']
  function toggle(v: string) {
    const old = note
      .split(/[，,、]/)
      .map((x) => x.trim())
      .filter(Boolean)
    remark((old.includes(v) ? old.filter((x) => v !== x) : [...old, v]).join('，').slice(0, 50))
  }
  function save() {
    if (pending || qty > limit || dish.sold_out) return
    const item = dishLine(dish, spec, qty, note.trim())
    const copy = cart.slice()
    if (index !== undefined) copy[index] = item
    else {
      const i = copy.findIndex(
        (l) =>
          l.menu_item_id === item.menu_item_id &&
          l.spec === item.spec &&
          l.note === item.note &&
          l.price_cents === item.price_cents &&
          l.quantity + qty <= 99,
      )
      if (i >= 0) copy[i] = { ...item, quantity: copy[i].quantity + qty }
      else copy.push(item)
    }
    updateCart(copy)
    toast(original ? '已更新这份餐品' : dish.name + ' × ' + qty + ' 已加入餐篮')
    close()
  }
  return (
    <Sheet title={original ? '修改餐品' : '选择口味'} close={close}>
      <div className="foodsummary">
        <Picture d={dish} />
        <div>
          <h2>{dish.name}</h2>
          <p>{dish.description}</p>
          <small className="dish-time">单份约 {durationText(dishSeconds(dish))}</small>
          <b className="price">{yuan(unitPrice(dish, spec))}</b>
          {dish.stock !== null && (
            <small>
              {' '}
              · {dish.daily_limit != null ? '今日备 ' + dish.daily_limit + ' 份 · ' : ''}余{' '}
              {dish.stock} 份
            </small>
          )}
        </div>
      </div>
      {hasSize(dish) && (
        <>
          <h4>份量</h4>
          <div className="pills">
            {(['小份', '标准', '大份'] as const).map((v) => (
              <button key={v} className={v === spec ? 'on' : ''} onClick={() => size(v)}>
                {v} {yuan(unitPrice(dish, v))}
              </button>
            ))}
          </div>
        </>
      )}
      <label className="field">
        想怎么做
        <input
          value={note}
          onChange={(e) => remark(e.target.value)}
          placeholder="写给后厨的备注，选填"
          maxLength={50}
        />
      </label>
      <div className="pills">
        {notes.map((v) => (
          <button key={v} className={note.includes(v) ? 'on' : ''} onClick={() => toggle(v)}>
            {v}
          </button>
        ))}
      </div>
      <p className="small">配料为简要说明。有过敏或严格忌口，请先与店员确认。</p>
      <div className="row between">
        <b>数量</b>
        <Counter qty={qty} change={how} max={limit} />
      </div>
      {limit < qty && <p className="warn">今日余量不足，最多还能选 {Math.max(0, limit)} 份。</p>}
      {dish.stock !== null && limit >= 1 && (
        <div className="row between wrap quota-note">
          <small>{qty === limit ? '已选至可售上限' : '本次最多选 ' + limit + ' 份'}</small>
          {qty < limit && (
            <button className="text" onClick={() => how(limit)}>
              选满 {limit} 份
            </button>
          )}
        </div>
      )}
      <button
        className="primary full"
        onClick={save}
        disabled={dish.sold_out || qty > limit || !!pending}
      >
        {pending
          ? '请先核对未回执订单'
          : dish.sold_out
            ? '已售罄'
            : (original ? '保存调整' : '加入餐篮') + ' · ' + yuan(unitPrice(dish, spec) * qty)}
      </button>
    </Sheet>
  )
}
export function Picture({ d }: { d: Dish }) {
  return (
    <div className="pic">
      <img loading="lazy" src={pic(d)} alt={d.name} />
      {(d.photo === 1 || d.photo === null) && <span>AI 生成</span>}
      {d.sold_out && <b>已售罄</b>}
    </div>
  )
}
export function TableChooser({ close }: { close: () => void }) {
  const { info, menu, seat, changeSeat } = useShop()
  return (
    <Sheet title={info.local ? '选择桌号' : '确认桌号'} close={close}>
      {info.local ? (
        <>
          <p>选桌后，点餐首页会显示对应桌码。已提交的订单保留在原桌。</p>
          <div className="tables">
            {Array.from({ length: menu.tables }, (_, i) => tableNo(i + 1)).map((n) => (
              <button
                key={n}
                className={seat.number === n ? 'on' : ''}
                onClick={() => {
                  changeSeat(n)
                  close()
                }}
              >
                {n}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <h2>{seat.number ? seat.number + ' 桌' : '还未绑定桌号'}</h2>
          <p>用微信「扫一扫」扫描新桌的点餐码，打开后请核对桌号。已提交的订单保留在原桌。</p>
          {isAndroid() && (
            <button className="primary full" onClick={startScan}>
              扫桌码
            </button>
          )}
        </>
      )}
    </Sheet>
  )
}
export const isAndroid = () => navigator.userAgent.includes('TaoXianJu/')
export const startScan = () => {
  location.href = 'taoxianju://scan'
}
export function MenuPage({ ask }: { ask: (s?: string) => void }) {
  const { menu, cart, updateCart, toast, pending } = useShop()
  const [q, find] = useState(''),
    [cat, filter] = useState(0),
    [id, open] = useState(0)
  const dish = menu.items.find((d) => d.id === id)
  const keyword = q.trim().replace('鱼子', '鱼籽')
  const items = menu.items.filter(
    (i) =>
      (!cat || i.category_id === cat) && (!keyword || (i.name + i.description).includes(keyword)),
  )
  const special = menu.items.find((i) => i.id === 1 && !i.sold_out)
  const hero = special || menu.items.find((i) => !i.sold_out)
  const quick = (d: Dish) => {
    if (pending) {
      to('cart')
      return
    }
    if (d.stock !== null && count(cart, d.id) >= d.stock) {
      toast('剩余份数不足')
      return
    }
    const n = cart.findIndex(
      (i) =>
        i.menu_item_id === d.id &&
        i.spec === '标准' &&
        !i.note &&
        i.quantity < 99 &&
        i.price_cents === d.price_cents,
    )
    updateCart(
      n === -1
        ? [...cart, dishLine(d)]
        : cart.map((l, i) => (n === i ? { ...l, quantity: l.quantity + 1 } : l)),
    )
  }
  return (
    <>
      {!q && !cat && hero && (
        <section className="hero">
          <div className="herotext">
            <div className="eyebrow">
              <span /> 陶仙居 · 今日面馆
            </div>
            <h1>{special ? '热面趁早，\n拌开正好。' : '挑碗合口的面'}</h1>
            <button className="gold" onClick={() => open(hero.id)}>
              {hero.name} {yuan(hero.price_cents)}
              <ArrowRight />
            </button>
          </div>
          <img
            src={special && special.photo === null ? '/food/hero.png' : pic(hero)}
            className={!special || hero.photo !== null ? 'realhero' : ''}
            alt={hero.name}
          />
          {hero.photo !== 0 && <small>AI 生成插画</small>}
        </section>
      )}
      <button className="prompt mobileask" onClick={() => ask()}>
        <img src="/food/tao.png" alt="" />
        <span>
          <b>让小陶帮你点</b>
          <small>说人数、口味或预算，随时改菜</small>
        </span>
        <ChevronRight />
      </button>
      {!menu.open && <p className="warn">暂时停止接单。您仍可浏览菜单和已下的订单。</p>}
      <div className="filterbar">
        <div className="search">
          <Search />
          <input
            value={q}
            aria-label="搜索菜单"
            placeholder="搜菜名、配料或口味"
            onChange={(e) => find(e.target.value)}
          />
          {q && (
            <button aria-label="清除搜索" onClick={() => find('')}>
              <X />
            </button>
          )}
        </div>
        <div className="tabs">
          {[{ id: 0, name: '全部' }, ...menu.categories].map((c) => (
            <button
              aria-pressed={cat === c.id}
              className={cat === c.id ? 'on' : ''}
              key={c.id}
              onClick={() => filter(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>
      {!items.length && (
        <Blank
          title="没找到这款餐品"
          button="看全部菜品"
          go={() => {
            find('')
            filter(0)
          }}
        />
      )}
      {menu.categories.map((c) => {
        const arr = items.filter((i) => i.category_id === c.id)
        return (
          arr.length > 0 && (
            <section key={c.id} className="foodgroup">
              <h2>
                {c.name}
                <small>{arr.length} 款</small>
              </h2>
              <div className="foods">
                {arr.map((d) => (
                  <article key={d.id} className={'dish' + (d.sold_out ? ' sold' : '')}>
                    <button
                      className="detail"
                      onClick={() => open(d.id)}
                      aria-label={'选择' + d.name}
                    >
                      <Picture d={d} />
                      <div>
                        <h3>{d.name}</h3>
                        <p>{d.description}</p>
                        <small className="dish-time">约 {durationText(dishSeconds(d))}</small>
                        <div className="foodfoot">
                          <b className="price">{yuan(d.price_cents)}</b>
                          {d.stock !== null && (
                            <small className="red">
                              {d.daily_limit != null ? '今备 ' + d.daily_limit + ' · ' : ''}
                              {d.sold_out
                                ? '已售罄'
                                : count(cart, d.id) >= d.stock
                                  ? '已选满'
                                  : '剩 ' + d.stock + ' 份'}
                            </small>
                          )}
                        </div>
                      </div>
                    </button>
                    {!d.sold_out && (
                      <button
                        className="quick"
                        aria-label={'加一份' + d.name}
                        disabled={!menu.open || (d.stock != null && count(cart, d.id) >= d.stock)}
                        onClick={() => quick(d)}
                      >
                        {count(cart, d.id) > 0 && <span>{count(cart, d.id)}</span>}
                        <Plus />
                      </button>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )
        )
      })}
      {dish && <DishEditor dish={dish} close={() => open(0)} />}
      <p className="footnote">标价为标准份。图片为餐品示意，具体以门店出品为准。</p>
    </>
  )
}
export function MiniCart({ inline = false }: { inline?: boolean }) {
  const { cart, pending, canUndo, undo } = useShop()
  if (!cart.length && !pending) return null
  return (
    <div className={'mini ' + (inline ? 'inline' : 'floating')}>
      <button className="summary" onClick={() => to('cart')}>
        <span className="bag">
          <ShoppingBag />
          <b>{count(cart)}</b>
        </span>
        <span>
          <b>{pending ? '核对原订单' : yuan(total(cart))}</b>
          <small>{pending ? '未收到回执' : '已选 ' + count(cart) + ' 份'}</small>
        </span>
      </button>
      {canUndo && !pending && (
        <button aria-label="撤销上一步" className="miniundo" onClick={undo}>
          <Undo2 />
        </button>
      )}
      <button className="gold" onClick={() => to('cart')}>
        {pending ? '去核对' : '去结算'} <ArrowRight />
      </button>
    </div>
  )
}
export function CartPage() {
  const {
    orders,
    cart,
    menu,
    seat,
    changeSeat,
    member,
    info,
    issue,
    toast,
    run,
    busy,
    pending,
    setPending,
    updateCart,
    canUndo,
    undo,
    online,
    refresh,
  } = useShop()
  const [edit, choose] = useState(-1),
    [pick, table] = useState(false),
    [mode, way] = useState(get<string>('mode', 'dine_in')),
    [coupon, setCoupon] = useState(0),
    [pts, spend] = useState(0),
    [receipt, done] = useState<Order | null>(null)
  const success = receipt ? orders.find((o) => o.id === receipt.id) || receipt : null
  const [confirm, clear] = useState(false),
    lock = useRef(false)
  const lines = pending?.items || cart
  const d = menu.items.find((v) => v.id === cart[edit]?.menu_item_id)
  const warnings = checkLines(lines, menu)
  const sum = total(lines),
    cards = member?.coupons || [],
    drinks = drinkTotal(lines, menu.items),
    statusOf = (c: Voucher) => voucherStatus(c, c.drinks ? drinks : sum),
    best = cards
      .filter((c) => !statusOf(c))
      .sort((a, b) => b.value_cents - a.value_cents || a.expires_at - b.expires_at)[0],
    card = cards.find((c) => c.id === coupon && !statusOf(c))
  const saving = card?.value_cents ?? 0
  const maxPoints =
    Math.max(0, Math.floor(Math.min(member?.available || 0, sum - saving - 1) / 100)) * 100
  const actual = Math.min(maxPoints, pts)
  const amount = pending?.expected_cents ?? sum - saving - actual
  const ready = seat.number && +seat.number <= menu.tables && (info.local || seat.k)
  const itemChange = (i: number, n: number) =>
    updateCart(cart.map((l, j) => (j === i ? { ...l, quantity: n } : l)).filter((l) => l.quantity))
  const sent = (o: Order) => {
    setPending(null)
    updateCart([], false)
    put('plan', null, true)
    changeSeat(seat.number, seat.k)
    done(o)
    setCoupon(0)
    spend(0)
    window.scrollTo(0, 0)
  }
  const submit = async () => {
    if (lock.current || busy) return
    lock.current = true
    try {
      if (!pending && !ready) {
        table(true)
        return
      }
      const payload = pending || {
        table_no: seat.number,
        table_key: seat.k,
        mode,
        items: cart,
        expected_cents: amount,
        points: actual,
        coupon: saving ? card!.id : 0,
        request_id: code(),
        scan_started_at: seat.start,
      }
      await run(async () => {
        setPending(payload)
        try {
          const { order } = await api<{ order: Order }>('order', payload)
          sent(order)
        } catch (e: any) {
          if (!['OFFLINE', 'SERVER', 'DEVICE', 'RESET'].includes(e.key)) setPending(null)
          throw e
        }
      })
    } finally {
      lock.current = false
    }
  }
  async function checkExisting() {
    if (!pending) return
    await run(async () => {
      const r = await api('order-lookup', { request_id: pending.request_id })
      if (r.order) sent(r.order)
      else {
        setPending(null)
        toast('未查到原单，可继续修改并重新提交。')
      }
    })
  }
  if (success)
    return (
      <div className="surface receipt">
        <div className="tick">
          <Check />
        </div>
        <h2>
          {success.auto_ready
            ? success.stage === 'ready'
              ? '餐品已做好 · 待取餐'
              : success.stage === 'completed'
                ? '已取餐 · 已完成'
                : success.stage === 'preparing'
                  ? '后厨已接单'
                  : stageLabel[success.stage]
            : '后厨已收单'}
        </h2>
        <h1>{success.pickup}</h1>
        <Cooking order={success} />
        <Collection order={success} />
        <p>
          已自动发送至后厨 · 取餐号 {success.pickup} · 登记用时 {success.elapsed_ms} 毫秒
        </p>
        <p>
          {success.table_no} 桌 · {modeLabel(success.mode)} · {success.paid ? '已收款' : '到店付款'}{' '}
          {yuan(success.charged)}
        </p>
        <div className="dashed" />
        {success.items.map((l, i) => (
          <div key={i} className="row between">
            <span>
              {titleLine(l)} × {l.quantity}
            </span>
            <b>{yuan(l.quantity * l.price_cents)}</b>
          </div>
        ))}
        <button className="primary full" onClick={() => to('orders')}>
          查看制作进度
          <ArrowRight />
        </button>
        <button className="ghost full" onClick={() => to('menu')}>
          继续点餐
        </button>
      </div>
    )
  if (!lines.length)
    return (
      <>
        <Blank title="餐篮还空着" button="去点餐" go={() => to('menu')} />
        {canUndo && (
          <button className="ghost full" onClick={undo}>
            <Undo2 />
            恢复刚才的餐品
          </button>
        )}
      </>
    )
  return (
    <div className="stack">
      {pending && (
        <div className="warn">
          <b>上次提交还没收到回执</b>
          <p>请先查询原单。按原单重试时会使用相同编号，收过的订单只返回原回执。</p>
          <button className="primary" disabled={busy || !online} onClick={checkExisting}>
            查询原单
          </button>
        </div>
      )}
      <section className="surface">
        <div className="row between">
          <button className="ghost" onClick={() => table(true)} disabled={!!pending}>
            <Utensils />
            {pending?.table_no || seat.number || '选择'} 桌 <ChevronDown />
          </button>
          <div className="toggle">
            {['dine_in', 'takeaway'].map((m) => (
              <button
                key={m}
                className={(pending?.mode || mode) === m ? 'on' : ''}
                disabled={!!pending}
                onClick={() => {
                  way(m)
                  put('mode', m)
                }}
              >
                {modeLabel(m)}
              </button>
            ))}
          </div>
        </div>
        {!ready && !pending && <p className="warn">手机点餐需要扫本桌二维码。</p>}
        <div className="sectionhead">
          <h2>餐篮 · {count(lines)} 份</h2>
          {!pending && (
            <div className="row">
              {canUndo && (
                <button className="text" onClick={undo}>
                  <Undo2 />
                  撤销
                </button>
              )}
              <button className="text" onClick={() => clear(true)}>
                <Trash2 />
                清空
              </button>
            </div>
          )}
        </div>
        {lines.map((l, i) => {
          const dish = menu.items.find((x) => x.id === l.menu_item_id)
          return (
            <div className="basketline" key={i}>
              {dish && <Picture d={dish} />}
              <div className="grow">
                <h3>{l.name}</h3>
                <p>
                  {l.spec} {l.note}
                </p>
                <b className="price">{yuan(l.quantity * l.price_cents)}</b>{' '}
                {dish && !pending && (
                  <button className="text" onClick={() => choose(i)}>
                    修改
                  </button>
                )}
              </div>
              {pending ? (
                <b>× {l.quantity}</b>
              ) : (
                <Counter
                  label={l.name}
                  qty={l.quantity}
                  min={0}
                  change={(n) => itemChange(i, n)}
                  max={dish?.stock == null ? 99 : dish.stock - count(cart, dish.id) + l.quantity}
                />
              )}
            </div>
          )
        })}
        {warnings.length > 0 && !pending && (
          <div className="warn">
            {warnings.map((s) => (
              <p key={s}>{s}</p>
            ))}
            <button
              className="ghost"
              onClick={() =>
                updateCart(
                  cart.map((l) => {
                    const d = menu.items.find((x) => x.id === l.menu_item_id)
                    return d ? dishLine(d, hasSize(d) ? l.spec : '标准', l.quantity, l.note) : l
                  }),
                )
              }
            >
              刷新餐品和价格
            </button>
          </div>
        )}
        {!pending && (
          <button className="text" onClick={() => to('menu')}>
            <Plus />
            继续加菜
          </button>
        )}
      </section>
      {!pending && (
        <section className="surface">
          <div className="row between">
            <h3>
              <Gift /> 会员优惠
            </h3>
            {!member && (
              <button className="text" onClick={() => to('club')}>
                自愿加入
                <ChevronRight />
              </button>
            )}
          </div>
          {member && (
            <>
              <small>每单可选 1 张券，可与积分同用。提交时预留，实收后核销。</small>
              {best && (
                <button
                  className="text"
                  disabled={card?.id === best.id}
                  onClick={() => setCoupon(best.id)}
                >
                  {card?.id === best.id ? '已选最优惠券' : '选最优惠券'} · 减{' '}
                  {yuan(best.value_cents)}
                </button>
              )}
              {cards
                .filter((c) => !c.used_at && c.expires_at > now())
                .map((c) => (
                  <label key={c.id} className="check">
                    <input
                      type="checkbox"
                      checked={card?.id === c.id}
                      disabled={!!statusOf(c)}
                      onChange={(e) => setCoupon(e.target.checked ? c.id : 0)}
                    />
                    {c.title} · {c.drinks ? '饮品' : ''}满 {c.minimum / 100} 减{' '}
                    {c.value_cents / 100} 元 {statusOf(c)}
                  </label>
                ))}
              <div className="row between">
                <span>
                  可用 {member.available} 积分<small>100 分抵 1 元</small>
                </span>
                <Counter
                  label="抵扣元数"
                  min={0}
                  max={maxPoints / 100}
                  qty={actual / 100}
                  change={(n) => spend(n * 100)}
                />
              </div>
            </>
          )}
        </section>
      )}
      <section className="surface">
        <div className="row between">
          <span>整单预计制作</span>
          <b className="dish-time">{durationText(cookSeconds(lines, menu.items))}</b>
        </div>
        <div className="row between">
          <span>餐品小计</span>
          <b>{yuan(sum)}</b>
        </div>
        {amount < sum && (
          <div className="row between">
            <span>
              {pending
                ? '优惠'
                : [card?.title, actual ? actual + ' 积分' : ''].filter(Boolean).join(' + ')}
              抵扣{pending ? '' : ' '}
            </span>
            <b>−{yuan(sum - amount)}</b>
          </div>
        )}
        <div className="dashed" />
        <div className="row between">
          <h3>到店付款</h3>
          <b className="bigprice">{yuan(amount)}</b>
        </div>
        <p className="small">
          {info.trial ? '试用单，不产生真实付款。' : '请向店员线下付款，店内确认收款后才记账。'}
          {!menu.open ? ' 门店已暂停接单。' : ''}
        </p>
        <button
          className="primary full"
          disabled={busy || !online || (!pending && (!!warnings.length || !menu.open))}
          onClick={submit}
        >
          {busy
            ? '正在核对…'
            : pending
              ? '按原单重试'
              : !ready
                ? '选择用餐桌号'
                : '提交订单 · ' + yuan(amount)}
          <ArrowRight />
        </button>
      </section>
      {edit >= 0 && d && <DishEditor dish={d} index={edit} close={() => choose(-1)} />}
      {pick && <TableChooser close={() => table(false)} />}
      {confirm && (
        <Sheet title="清空餐篮？" close={() => clear(false)}>
          <button
            className="primary full"
            onClick={() => {
              updateCart([])
              clear(false)
            }}
          >
            清空 {count(cart)} 份餐品
          </button>
        </Sheet>
      )}
    </div>
  )
}

export function OrdersPage({ tableOnly = false }: { tableOnly?: boolean }) {
  const { orders: history, seat, run, busy, menu, cart, updateCart, toast, pending } = useShop()
  const orders = tableOnly ? history.filter((o) => o.table_no === seat.number) : history

  const [call, send] = useState<Order | null>(null)
  const [cancel, stop] = useState(0),
    [comment, rate] = useState(0),
    [stars, setStars] = useState(0),
    [note, write] = useState(''),
    [open, detail] = useState(0)
  function reorder(o: Order) {
    const lines = o.items.flatMap((l) => {
      const d = menu.items.find((i) => i.id === l.menu_item_id && i.name === l.name)
      if (!d || d.sold_out) return []
      return [dishLine(d, hasSize(d) ? l.spec : '标准', l.quantity, l.note)]
    })
    if (lines.length !== o.items.length) {
      toast('上次的菜有改名或售罄，请重新选择。')
      return
    }
    if (pending) {
      to('cart')
      return
    }
    const problems = checkLines([...cart, ...lines], menu)
    if (problems.length) {
      toast(problems[0])
      return
    }
    updateCart([...cart, ...lines])
    to('cart')
    toast('已按今天的价格加入餐篮，请核对。')
  }
  if (tableOnly && !orders.length) return null
  if (!orders.length)
    return (
      <Blank
        title="还没有订单"
        hint="这台设备提交的订单会出现在这里。"
        button="现在点餐"
        go={() => to('menu')}
      />
    )
  return (
    <div className="stack">
      {orders.map((o) => {
        const active = status(o.stage)
        return (
          <section className={'surface ticket ' + (o.stage === 'ready' ? 'ready' : '')} key={o.id}>
            <div className="row between">
              <h2>
                {o.pickup}
                <small>
                  {o.table_no} 桌 · {modeLabel(o.mode)}
                </small>
              </h2>
              <b className={'badge ' + o.stage}>{stageLabel[o.stage]}</b>
            </div>
            {active && (
              <>
                <p className="success">
                  已自动发送至后厨 · 取餐号 {o.pickup} · 登记用时 {o.elapsed_ms} 毫秒
                </p>
                <div className="progress">
                  {stages.map((v, i) => (
                    <span key={v} className={i <= stages.indexOf(o.stage as any) ? 'past' : ''}>
                      <b>{i + 1}</b>
                      {stageLabel[v]}
                    </span>
                  ))}
                </div>
              </>
            )}
            <Cooking order={o} />
            <Collection order={o} />
            {o.stage === 'completed' && o.auto_ready && (
              <p className="success">取餐号 {o.pickup} · 已取餐 · 已完成</p>
            )}
            {o.stage === 'ready' && !o.auto_ready && (
              <p className="success">餐品做好啦，请凭 {o.pickup} 到柜台取餐。</p>
            )}
            {o.reason && <p>原因 · {o.reason}</p>}
            {o.items.map((l, i) => (
              <div className="row between ticketrow" key={i}>
                <span>
                  {titleLine(l)} × {l.quantity}
                </span>
                <b>{yuan(l.price_cents * l.quantity)}</b>
              </div>
            ))}
            <div className="dashed" />
            <div className="row between">
              <small>
                {time(o.created_at, true)} ·{' '}
                {o.stage === 'refunded' ? '已退' : o.paid ? '已收' : active ? '待收' : '取消'}
              </small>
              <h3>
                {o.charged !== o.total_cents && <s>{yuan(o.total_cents)}</s>} {yuan(o.charged)}
              </h3>
            </div>
            <div className="row between wrap">
              <button className="text" onClick={() => detail(open === o.id ? 0 : o.id)}>
                订单记录{open === o.id ? <ChevronUp /> : <ChevronDown />}
              </button>
              <div className="row wrap">
                {o.stage === 'pending' && !o.paid && (
                  <button className="ghost" onClick={() => stop(o.id)}>
                    取消订单
                  </button>
                )}
                {!active && (
                  <button className="ghost" onClick={() => reorder(o)}>
                    再来一单
                  </button>
                )}
                {o.stage === 'completed' && !o.review && (
                  <button
                    className="primary"
                    onClick={() => {
                      rate(o.id)
                      setStars(0)
                      write('')
                    }}
                  >
                    写评价
                  </button>
                )}
              </div>
            </div>
            {open === o.id && (
              <div className="soft">
                {o.events.map((e, i) => (
                  <p key={i}>
                    {time(e.happened, true)}　
                    {(stageLabel as any)[e.event] ||
                      ({ paid: '已收款', refund: '已退款', cancel: '已取消' } as any)[e.event]}
                  </p>
                ))}
                <small>提交至后厨登记用时 {(o.elapsed_ms / 1000).toFixed(1)} 秒</small>
              </div>
            )}
            {!o.reason && o.created_at > now() - 86400000 && (
              <div className="row wrap tablehelp">
                {o.help && (
                  <div className="grow">
                    <b>
                      {o.help.issue} ·{' '}
                      {o.help.handled ? '已处理' : o.help.ack ? '店员已响应' : '已通知店员'}
                    </b>
                    <small>{time(o.help.handled || o.help.ack || o.help.created)}</small>
                  </div>
                )}
                {(!o.help || o.help.handled) && (
                  <button className="text" onClick={() => send(o)}>
                    <MessageCircle />
                    呼叫店员
                  </button>
                )}
              </div>
            )}
            {o.review && (
              <div className="soft">
                <Stars value={o.customer_stars || 0} />
                {o.customer_stars && <b>{ratingLabel(o.customer_stars)}</b>}
                <p>{o.review}</p>
                {o.reply && (
                  <div className="reply">
                    <b>掌柜回复</b>
                    <p>{o.reply}</p>
                  </div>
                )}
              </div>
            )}
          </section>
        )
      })}
      {call && (
        <Sheet title={'呼叫店员 · ' + call.table_no + ' 桌'} close={() => send(null)}>
          <p>{call.pickup}　点击原因即可向店内工作台发出一次请求。</p>
          <div className="pills">
            {(call.stage === 'completed'
              ? ['评价沟通', '核对账单']
              : ['需要餐具', '查看进度', '核对备注', '到桌收款', '其他帮助']
            ).map((issue) => (
              <button
                key={issue}
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await api('order/' + call.id + '/help', { issue })
                    send(null)
                    toast('已通知店员')
                  })
                }
              >
                {issue}
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {cancel > 0 && (
        <Sheet title="要取消这笔订单吗？" close={() => stop(0)}>
          <p>后厨接单或付款后就需要联系店员取消。</p>
          <button
            className="primary full"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api('order/' + cancel + '/cancel', {})
                stop(0)
                toast('订单已取消')
              })
            }
          >
            确定取消
          </button>
        </Sheet>
      )}
      {comment > 0 && (
        <Sheet title="这餐吃得怎么样？" close={() => rate(0)}>
          <div className="rating">
            <Stars value={stars} change={setStars} />
            <b>{stars ? stars + ' 星 · ' + ratingLabel(stars) : ratingGuide}</b>
          </div>
          <textarea
            aria-label="用餐评价"
            value={note}
            onChange={(e) => write(e.target.value)}
            maxLength={200}
            placeholder="说说这次的口味和服务，别填写联系方式"
          />
          <button
            className="primary full"
            disabled={busy || !stars || !note.trim()}
            onClick={() =>
              run(async () => {
                await api('order/' + comment + '/review', { content: note, stars })
                rate(0)
                toast('评价已送到店主端')
              })
            }
          >
            发送给店主
          </button>
        </Sheet>
      )}
    </div>
  )
}
function voucherStatus(c: Voucher, sum = Infinity) {
  return c.used_at
    ? '已核销'
    : c.reserved
      ? '已预留'
      : c.expires_at <= now()
        ? '已过期'
        : sum < c.minimum
          ? (c.drinks ? '饮品还差 ' : '差 ') + yuan(c.minimum - sum) + ' 可用'
          : ''
}
export function ClubPage() {
  const { member: m, run, busy, toast, info } = useShop()
  const [birth, month] = useState(0),
    [agree, tick] = useState(false),
    [pass, setPass] = useState(''),
    [transfer, show] = useState(false),
    [purchase, openPurchase] = useState(''),
    [history, showHistory] = useState(false)
  const active = m?.pass && m.pass.expires > now() ? m.pass : null
  const coupons = m?.coupons ?? []
  const usable = coupons.filter((c) => !voucherStatus(c))
  const monthly = info.trial && (
    <section className={'surface pass-promo ' + (active ? 'is-active' : '')}>
      <div className="row between wrap">
        <h2>常客月卡</h2>
        <b>{active ? '使用中' : '¥9.90 / 30 天'}</b>
      </div>
      <div className="perks">
        <div>
          <b>双倍积分</b>
          <small>实收每满 1 元积 2 分</small>
        </div>
        <div>
          <b>4 张专享券</b>
          <small>
            满 12 减 3 × 2<br />满 18 减 5 × 2
          </small>
        </div>
      </div>
      {active ? (
        <p>
          模拟实付 {yuan(active.price)} · 有效至 {time(active.expires, true)}，到期不续费。
        </p>
      ) : (
        <>
          <small>另享街坊卡权益。专享券与月卡同时到期，不自动续费。</small>
          <button className="primary full" disabled={busy} onClick={() => openPurchase(code())}>
            {m?.pass ? '续购常客月卡' : '购买常客月卡'} · ¥9.90
          </button>
          <small>仅供试用，模拟付款，不扣真钱。</small>
        </>
      )}
    </section>
  )
  return (
    <div className="stack">
      <section className={'membercard ' + (active ? 'premium-card' : '')}>
        <div className="row between">
          <b>陶仙居　·　{active ? '常客月卡' : '街坊卡'}</b>
          <Heart />
        </div>
        {m ? (
          <>
            <div className="row between">
              <h1>
                {m.available} <small>可用积分</small>
              </h1>
              <h1>
                {usable.length} <small>可用券</small>
              </h1>
            </div>
            <small>
              积分可抵 {yuan(Math.floor(m.available / 100) * 100)} ·{' '}
              {active ? '月卡双倍积分生效中' : '实收每满 1 元积 1 分'}
            </small>
            <div className="row between">
              <b>No. {m.code}</b>
              <span>{m.held > 0 ? '预留 ' + m.held + ' 分' : '到店常来坐坐'}</span>
            </div>
          </>
        ) : (
          <>
            <h1>入会领 200 积分 + 3 张券</h1>
            <small>自愿加入，不留手机号，不影响点餐。</small>
            {info.trial && (
              <button
                className="pass-jump"
                onClick={() =>
                  document
                    .querySelector('.pass-promo')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                }
              >
                查看 9.9 元常客月卡与专享券 <ChevronRight />
              </button>
            )}
          </>
        )}
      </section>
      {!m ? (
        <>
          <section className="surface">
            <div className="row between">
              <h2>领取街坊卡</h2>
              <b className="badge">免费入会</b>
            </div>
            <div className="starter-pack">
              <div>
                <b>¥2</b>入会券<small>满 10 元</small>
              </div>
              <div>
                <b>¥1</b>饮品券<small>饮品满 3 元</small>
              </div>
              <div>
                <b>¥5</b>双人餐券<small>满 30 元</small>
              </div>
            </div>
            <p>
              新会员 200 积分可抵 2 元。实收每满 1 元积 1 分。入会券、饮品券 14 天有效，双人餐券 30
              天有效。选填生日月，当月再领满 15 减 5 元券。
            </p>
            <label className="field">
              生日月份
              <select value={birth} onChange={(e) => month(+e.target.value)}>
                <option value={0}>暂不填写</option>
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1} 月
                  </option>
                ))}
              </select>
            </label>
            <label className="check">
              <input type="checkbox" checked={agree} onChange={(e) => tick(e.target.checked)} />
              愿意接收店内消息和回访券，可随时关闭
            </label>
            <button
              className="primary full"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api('club/join', { birth, consent: agree })
                  toast('200 积分和入会券包已到账')
                })
              }
            >
              一键加入
            </button>
            <button className="text full" onClick={() => show(true)}>
              已有会员卡，用迁移码转入
            </button>
          </section>
          {monthly}
        </>
      ) : (
        <>
          {monthly}
          <section className="surface">
            <div className="row between">
              <h3>
                <Gift /> 我的优惠券
              </h3>
              <button className="text" onClick={() => to('menu')}>
                去点餐 <ChevronRight />
              </button>
            </div>
            <div className="tabs">
              <button className={history ? '' : 'on'} onClick={() => showHistory(false)}>
                可使用 {usable.length}
              </button>
              <button className={history ? 'on' : ''} onClick={() => showHistory(true)}>
                已用 / 预留 / 过期 {coupons.length - usable.length}
              </button>
            </div>
            {!history && !usable.length && <p>暂时没有可用券。</p>}
            {history && usable.length === coupons.length && <p>暂无使用记录。</p>}
            {coupons
              .filter((c) => !!voucherStatus(c) === history)
              .map((c) => (
                <div key={c.id} className={'wallet-ticket ' + (voucherStatus(c) ? 'spent' : '')}>
                  <strong>{yuan(c.value_cents)}</strong>
                  <div>
                    <b>
                      {c.title} · {c.drinks ? '饮品' : ''}满 {c.minimum / 100} 元
                    </b>
                    <small>
                      {c.used_at
                        ? '核销 ' + time(c.used_at, true)
                        : '截止 ' + time(c.expires_at, true)}
                    </small>
                  </div>
                  <b>{voucherStatus(c) || '可使用'}</b>
                </div>
              ))}
            {!m.coupon && (
              <small>
                {m.birth ? m.birth + ' 月领取生日券' : '未填写生日月'} · 生日券满 15 减 5 元
              </small>
            )}
            <p>
              一单限一张券。每 100 积分抵 1
              元，可与券同用。取消释放预留，退款退回原券，原有效期不变。
            </p>
          </section>
          <section className="surface">
            <div className="dashed" />
            <div className="row between">
              <div>
                <h3>站内提醒</h3>
                <small>
                  {m.consent ? '已同意到店提醒和回访券 · 仅在这里接收' : '已关闭 · 不再接收新消息'}
                </small>
              </div>
              <button
                className="ghost"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await api('club/consent', { on: !m.consent })
                    toast(m.consent ? '已退订' : '已开启站内提醒')
                  })
                }
              >
                {m.consent ? '一键退订' : '同意接收'}
              </button>
            </div>
            {m.inbox.map((x) => (
              <div className="soft" key={x.created_at}>
                <small>{time(x.created_at, true)}</small>
                <p>{x.message}</p>
              </div>
            ))}
          </section>
          <section className="surface">
            <h3>积分流水</h3>
            {!m.log.length && <p>线下确认收款后积分到账。</p>}
            {m.log.map((x, i) => (
              <div className="row between split" key={i}>
                <div>
                  {x.reason ||
                    (x.paid_cents > 0 ? '实收 ' : '退款 ') + yuan(Math.abs(x.paid_cents))}
                  <small>
                    {time(x.created_at, true)}
                    {x.spent > 0
                      ? ' · 抵扣 ' + x.spent + ' 分，获得 ' + (x.delta + x.spent) + ' 分'
                      : x.spent < 0
                        ? ' · 退还 ' + -x.spent + ' 分，扣回 ' + (-x.delta - x.spent) + ' 分'
                        : ''}
                  </small>
                </div>
                <b>
                  {x.spent ? '净变动 ' : ''}
                  {x.delta > 0 ? '+' : ''}
                  {x.delta} 分
                </b>
              </div>
            ))}
            <button
              className="ghost full"
              onClick={() =>
                run(async () => {
                  const c = await api('club/transfer', {})
                  setPass(c.code)
                  show(true)
                })
              }
            >
              迁移到新设备
            </button>
          </section>
        </>
      )}
      <p className="footnote">
        会员卡绑定当前设备的店铺会话。清除数据或换浏览器前，请先在新设备完成转入。迁移后原设备不再持有此卡。
      </p>
      {purchase && (
        <Sheet title="确认购买常客月卡" close={() => openPurchase('')}>
          <h2>¥9.90 · 30 天</h2>
          <p>
            本机试用模拟收款，不产生真实扣款。确认后立即生效，有效期内实收每满 1 元积 2 分，另发 2
            张满 12 减 3 券和 2 张满 18 减 5 券，每单限用一张。到期不续费。
          </p>
          {!m && (
            <p>
              同时免费开通街坊卡，另得 200 积分和 3 张券。
              {agree ? '已勾选接收站内提醒，可随时退订。' : '站内提醒保持关闭。'}
            </p>
          )}
          <button
            className="primary full"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api('club/purchase', {
                  member: m?.id || 0,
                  price: passCost,
                  request_id: purchase,
                  confirm: true,
                  birth,
                  consent: agree,
                })
                openPurchase('')
                showHistory(false)
                toast('常客月卡已开通，4 张月卡券已到账')
              })
            }
          >
            模拟支付 ¥9.90
          </button>
          <button className="text full" onClick={() => openPurchase('')}>
            暂不购买
          </button>
        </Sheet>
      )}
      {transfer && (
        <Sheet
          title="转移街坊卡"
          close={() => {
            show(false)
            setPass('')
          }}
        >
          <p>迁移码 5 分钟有效，仅可使用一次。请勿转发给其他人。</p>
          {m ? (
            <div className="soft">
              <b className="copycode">{pass}</b>
              <p>请在新设备的会员页选择「用迁移码转入」。未结清的订单须先处理。</p>
            </div>
          ) : (
            <>
              <input
                aria-label="迁移码"
                placeholder="旧设备生成的迁移码"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                maxLength={40}
              />
              <button
                className="primary full"
                disabled={busy || !pass.trim()}
                onClick={() =>
                  run(async () => {
                    await api('club/transfer', { code: pass.trim() })
                    setPass('')
                    show(false)
                    toast('会员卡已转入')
                  })
                }
              >
                转入本机
              </button>
            </>
          )}
        </Sheet>
      )}
    </div>
  )
}
