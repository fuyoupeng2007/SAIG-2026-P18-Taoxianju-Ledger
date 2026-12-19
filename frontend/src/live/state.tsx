import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { AlertCircle, ChevronRight, Minus, Plus, Star, X } from 'lucide-react'
import { unitPrice, yuan } from '../../../shared/menu.js'
export { unitPrice, yuan }
export type Dish = {
  id: number
  name: string
  description: string
  category_id: number
  price_cents: number
  daily_limit?: number | null
  committed?: number
  stock: number | null
  sold_out: boolean
  manual: boolean
  version: number
  photo: number | null
}
export type Menu = {
  name: string
  version: number
  open: boolean
  auto?: boolean
  tables: number
  trial: boolean
  items: Dish[]
  categories: { id: number; name: string }[]
}
export type Line = {
  menu_item_id: number
  name: string
  price_cents: number
  spec: '大份' | '标准' | '小份'
  quantity: number
  note: string
}
export type Stage = 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled' | 'refunded'
export type Order = {
  help?: { id: number; issue: string; created: number; ack: number | null; handled: number | null }
  id: number
  table_no: string
  mode: 'dine_in' | 'takeaway'
  stage: Stage
  auto_ready?: number | null
  pickup: string
  total_cents: number
  charged: number
  coupon: number | null
  points: number
  paid: number | null
  reason: string
  created_at: number
  received_at: number
  elapsed_ms: number
  events: { event: string; happened: number }[]
  items: Line[]
  customer_stars: number | null
  review?: string
  reply?: string
}
export type Voucher = {
  drinks: boolean
  id: number
  used_at: number | null
  reserved: number | null
  expires_at: number
  minimum: number
  value_cents: number
  title: string
}
export type Card = {
  pass: { id: number; started: number; expires: number; price: number } | null
  coupons: Voucher[]
  id: number
  code: string
  consent: number
  points: number
  available: number
  held: number
  birth: number
  coupon?: { id: number; used_at: number; reserved: number; expires_at: number }
  log: { reason?: string; created_at: number; paid_cents: number; delta: number; spent: number }[]
  inbox: { message: string; created_at: number }[]
}
export type Info = {
  attention?: { count: number; id: number }
  role: 'guest' | 'owner' | 'kitchen'
  local: boolean
  pin: boolean
  account?: boolean
  ownerName?: string
  initialPin?: boolean
  lastPhone?: number
  lastMenu?: number
  trial: boolean
  space: string
  epoch: string
  serverNow: number
  device: string
  phone: boolean
  speech: boolean
  model: { state: string; name: string }
  today: string
  version: string
  apk: boolean
}
export type Change = {
  id: number
  version: number
  price_cents?: number
  stock?: number
  sold_out?: boolean
}
export type RecordItem = { goods: string; unit: string; quantity: number; amount_cents: number }
export type Entry =
  { text: string; confirm: RecordItem } | { text: string; many: true; confirm: RecordItem[] }
export type Plan = { lines: Line[]; prefs?: Record<string, unknown> }
export type Answer = {
  message: string
  actions: string[]
  open?: string
  method: string
  elapsed?: number
  lines?: Line[]
  total?: number
  prefs?: Record<string, unknown>
  clear?: boolean
  entry?: Entry
  change?: Change
}
export type Group = { who: 'me' | 'tao'; say: string; data?: Answer; key: string; done?: boolean }
export type Tool = { customer: Plan | null; history: Group[]; shop: Group[] }
export type Draft = {
  table_no: string
  table_key: string
  mode: string
  request_id: string
  items: Line[]
  expected_cents: number
  scan_started_at: number
  points: number
  coupon: number
}
export const stageLabel: Record<Stage, string> = {
  pending: '待接单',
  preparing: '制作中',
  ready: '待取餐',
  completed: '已完成',
  refunded: '已退款',
  cancelled: '已取消',
}
export const stages = ['pending', 'preparing', 'ready', 'completed'] as const
export const modeLabel = (mode: string) => (mode === 'takeaway' ? '打包' : '堂食')
export const money = (n: number) => (n < 0 ? '-' : '') + yuan(Math.abs(n))
export const total = (l: Line[]) => l.reduce((a, b) => a + b.price_cents * b.quantity, 0)
export const count = (l: Line[], id?: number) =>
  l.reduce((a, b) => a + (!id || id === b.menu_item_id ? b.quantity : 0), 0)
export const tableNo = (n: number) => String(n).padStart(2, '0')
export const time = (ms: number, long = false) =>
  new Date(ms + 28800000)
    .toISOString()
    .slice(long ? 5 : 11, 16)
    .replace('T', ' ')
export const now = () => Date.now() + offset
export const code = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('')
export const status = (stage: Stage) => stages.some((x, i) => x === stage && i <= 2)
export function titleLine(l: Line) {
  return [l.name, l.spec !== '标准' ? l.spec : '', l.note].filter(Boolean).join(' · ')
}
export function dishLine(d: Dish, spec: Line['spec'] = '标准', quantity = 1, note = ''): Line {
  return { menu_item_id: d.id, name: d.name, price_cents: unitPrice(d, spec), spec, quantity, note }
}
export const pic = (d: Dish) =>
  d.photo !== null
    ? '/api/photo/' + d.id + '?v=' + d.version
    : '/food/' + (d.id > 24 ? 'tao' : d.id) + '.png'
export const to = (page: string) => {
  if (route() !== page) location.hash = page
}
export const route = () => location.hash.slice(1).split('/')[0] || 'menu'
export const shopPages = [
  'owner',
  'queue',
  'stock',
  'books',
  'feedback',
  'members',
  'works',
  'manage',
  'scan',
  'install',
  'proof',
  'helper',
  'audit',
]
export const working = (page: string) => shopPages.includes(page)
export const errorText: Record<string, string> = {
  CONFIRM_REPLY: '需由店长点击发送回复。',
  SAMPLES: '请检查 3006 端口和本机样例目录，没有停止其他程序。',
  HELP_OPEN: '这笔呼叫已经送达，店员正在处理。',
  HELP_RATE: '上次呼叫刚刚送达，请稍候再试。',
  DEVICE: '设备凭据已失效，请刷新页面重新连接。',
  RESET: '本机已重新启动或切换账本，请刷新页面。',
  INPUT: '请检查输入的各个项目。',
  PRICE: '价格或餐品已变化，请核对新金额再提交。',
  STOCK: '剩余份数不够，请减少数量。',
  SOLD: '刚刚已售罄，请替换餐品。',
  TABLE: '请选有效的桌号。',
  TABLE_KEY: '桌码已失效，请重扫本桌二维码。',
  CLOSED: '门店暂停接单。',
  COUPON: '此券不可用，请检查门槛、有效期及预留状态。',
  ACTIVE_PASS: '常客月卡仍在有效期内，不会重复购买。',
  ISSUED: '已发过回访券，不能重复发放。',
  POINTS: '积分余额不足或不是 100 分的整倍数。',
  TOTAL: '优惠后应收须大于 0 元。',
  KEY: '订单标识有误。',
  REUSED: '这笔请求的内容已改变，请先核对订单。',
  PENDING_LIMIT: '已有多笔待接单，请先联系店员。',
  LIMIT: '超过单次可提交的数量。',
  STATE: '状态已变化，已为你刷新。',
  UNPAID: '请先到店主端确认线下收款。',
  RECEIPT: '款项已记录或金额有误，请核对。',
  PAID: '这笔已付款，请由店主操作退款。',
  SPENT: '积分已使用或被其他订单预留，请先处理关联订单。',
  AUTH: '店长名或密码不正确。',
  PC: '请从门店电脑操作。',
  WEAK: '请设置至少 8 位且不重复的口令。',
  ACCESS: '需要相应的店员权限，请重新连接。',
  EXPIRED: '配对码已使用或过期，请重新生成。',
  ACTIVE: '请先处理仍在进行的订单。',
  DUPLICATE: '菜名已存在，请换一个名字。',
  PHOTO: '请核对图片格式、来源和授权。',
  SIZE: '文件太大，请选择较小的图片。',
  SENT: '这条回复已发出。',
  NO_CONSENT: '该会员未同意提醒。',
  WAIT: '24 小时内已提醒过。',
  JOINED: '本机已有关联的会员卡。',
  PRIVACY: '请去掉联系方式、地址或单号。',
  UNSAFE: '请去掉诱导评价或返现内容。',
  WORDS: '请调整极限词或功效类表述。',
  NOTE: '备注里请勿包含联系方式或不当用语。',
  PARSE: '请说清收支、数量、单位和品名。进货还需报金额。',
  STALE: '内容已被更新，请重新打开再试。',
  VOICE: '没听清，请再说一次或直接打字。',
  ENGINE: '本机语音引擎未就绪，请先手动输入。',
  QUIET: '声音太轻，请靠近麦克风再试。',
  NETWORK: '手机连接未开启，请先连接门店 Wi-Fi。',
  RATE: '操作频繁，稍后再试。',
  BUSY: '当前请求较多，稍后再试。',
  MISSING: '没有找到此内容。',
  OFFLINE: '暂时连不上门店电脑，请检查 Wi-Fi。',
  SERVER: '门店电脑暂时忙，请稍后重试。',
  TYPE: '页面版本已变化，请刷新。',
  SETUP: '请先在本机电脑设置口令。',
}
let epoch = '',
  offset = 0,
  prefix = 'txj.'
export class Problem extends Error {
  constructor(
    public key: string,
    details?: { name?: string; left?: number },
  ) {
    super(
      (details?.name ? details.name + ' · ' : '') +
        (errorText[key] || errorText.SERVER) +
        (details?.left != null ? ' 还剩 ' + details.left + ' 份。' : ''),
    )
  }
}
export async function api<T = any>(name: string, body?: unknown): Promise<T> {
  const controller = new AbortController(),
    id = window.setTimeout(
      () => controller.abort(),
      ['talk', 'voice'].includes(name) || name.endsWith('/rewrite') ? 85000 : 15000,
    )
  try {
    const res = await fetch('/api/' + name, {
      method: body === undefined ? 'GET' : 'POST',
      headers:
        body === undefined
          ? {}
          : { 'Content-Type': 'application/json', 'X-Tao': '1', 'X-Store': epoch },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      cache: 'no-store',
    })
    const data = await res.json()
    if (!res.ok) throw new Problem(data.code, data)
    return data
  } catch (e) {
    if (e instanceof Problem) throw e
    throw new Problem('OFFLINE')
  } finally {
    clearTimeout(id)
  }
}
export const storage = (k: string) => prefix + k
export function get<T>(k: string, fallback: T, session = false): T {
  try {
    const v = (session ? sessionStorage : localStorage).getItem(storage(k))
    return v ? JSON.parse(v) : fallback
  } catch {
    return fallback
  }
}
export function put(k: string, v: any, session = false) {
  try {
    const store = session ? sessionStorage : localStorage
    v === null ? store.removeItem(storage(k)) : store.setItem(storage(k), JSON.stringify(v))
    return true
  } catch {
    return false
  }
}
const started = Date.now()
export async function initial() {
  const info = await api<Info>('init')
  epoch = info.epoch
  prefix = 'txj.' + info.space + '.' + info.device + '.'
  offset = info.serverNow - Date.now()
  const params = new URLSearchParams(location.search)
  const table = params.get('table'),
    k = params.get('k') || ''
  if (table && /^\d{1,3}$/.test(table)) {
    put('seat', { number: table, k, start: started + offset }, true)
    history.replaceState(
      null,
      '',
      location.pathname + (location.hash === '#owner' ? '#owner' : '#menu'),
    )
  }
  const pairing = location.hash.match(/^#connect\/([\w-]+)$/)
  if (pairing) {
    history.replaceState(null, '', location.pathname + '#menu')
    const role = await api('login', { token: pairing[1] })
    history.replaceState(
      null,
      '',
      location.pathname + (role.role === 'owner' ? '#owner' : '#queue'),
    )
    return api<Info>('init')
  }
  return info
}
export function checkLines(lines: Line[], menu: Menu) {
  const wrong: string[] = []
  for (const l of lines) {
    const d = menu.items.find((x) => x.id === l.menu_item_id)
    if (!d || d.sold_out) wrong.push(l.name + '已售罄或下架')
    else if (d.stock !== null && d.stock < count(lines, d.id))
      wrong.push(d.name + '只剩 ' + d.stock + ' 份')
    else if (d.name !== l.name || unitPrice(d, l.spec) !== l.price_cents)
      wrong.push(l.name + '的名称或价格变了')
  }
  return [...new Set(wrong)]
}
type Shop = {
  info: Info
  menu: Menu
  orders: Order[]
  staff: Order[]
  member: Card | null
  page: string
  owner: boolean
  large: boolean
  setLarge: (b: boolean) => void
  online: boolean
  version: number
  message: string
  toast: (s: string) => void
  issue: (e: any) => void
  refresh: () => Promise<void>
  busy: boolean
  run: (fn: () => Promise<void>) => Promise<void>
  cart: Line[]
  updateCart: (l: Line[], undo?: boolean) => void
  undo: () => void
  canUndo: boolean
  seat: { number: string; k: string; start: number }
  changeSeat: (n: string, k?: string) => void
  askText: string
  setAskText: (s: string) => void
  pending: Draft | null
  setPending: (d: Draft | null) => void
  login: () => Promise<void>
}
const Context = createContext<Shop | null>(null)
export const useShop = () => useContext(Context)!
export function Provider({ initial: base, children }: { initial: Info; children: ReactNode }) {
  const [info, setInfo] = useState(base),
    [menu, setMenu] = useState<Menu>(),
    [orders, setOrders] = useState<Order[]>([]),
    [staff, setStaff] = useState<Order[]>([]),
    [member, setMember] = useState<Card | null>(null)
  const [page, setPage] = useState(route()),
    [large, big] = useState(get('big', false)),
    [online, connected] = useState(true),
    [version, bump] = useState(0),
    [msg, say] = useState(''),
    [busy, lock] = useState(false)
  const [cart, store] = useState<Line[]>(() => get('cart', [])),
    [last, remember] = useState<Line[] | null>(null)
  const [seat, setSeat] = useState(() =>
    get('seat', { number: base.local ? '03' : '', k: '', start: started + offset }, true),
  )
  const [pending, setDraft] = useState<Draft | null>(() => get('draft', null))
  const [askText, setAskText] = useState('')
  const request = useRef(0),
    timer = useRef(0),
    acting = useRef(false),
    alive = useRef(true)
  const toast = useCallback((s: string) => {
    clearTimeout(timer.current)
    say(s)
    timer.current = window.setTimeout(() => say(''), 4200)
  }, [])
  const issue = useCallback(
    (e: any) => {
      toast(e?.message || '无法完成这次操作。')
      if (e?.key === 'OFFLINE') connected(false)
      if (['RESET', 'DEVICE'].includes(e?.key)) location.reload()
    },
    [toast],
  )
  const refresh = useCallback(async () => {
    const seq = ++request.current
    try {
      const c = await api<{
        profile: Info
        menu: Menu
        orders: Order[]
        member: Card | null
        staff: Order[]
      }>('state' + (working(route()) ? '?staff=1' : ''))
      const profile = c.profile
      if (
        profile.space !== base.space ||
        profile.device !== base.device ||
        profile.epoch !== epoch
      ) {
        location.reload()
        return
      }
      if (request.current !== seq || !alive.current) return
      setInfo(profile)
      setMenu(c.menu)
      setOrders(c.orders)
      setMember(c.member)
      setStaff(c.staff)
      connected(true)
      bump((v) => v + 1)
    } catch (e: any) {
      if (request.current !== seq) return
      if (e.key === 'OFFLINE') connected(false)
      else issue(e)
    }
  }, [base, issue])
  const run = async (fn: () => Promise<void>) => {
    if (acting.current) return
    acting.current = true
    lock(true)
    try {
      await fn()
    } catch (e) {
      issue(e)
    } finally {
      await refresh()
      acting.current = false
      lock(false)
    }
  }
  useEffect(() => {
    alive.current = true
    let stream: EventSource | undefined,
      t = 0
    const later = () => {
      window.clearTimeout(t)
      t = window.setTimeout(refresh, 80)
    }
    const start = () => {
      stream?.close()
      if (!window.EventSource) return
      stream = new EventSource('/api/events')
      stream.onmessage = (e) => {
        if (e.data === 'reset') {
          location.reload()
          return
        }
        later()
      }
      stream.onerror = () => {
        if (navigator.onLine === false) connected(false)
        later()
      }
    }
    const change = () => {
      setPage(route())
      window.scrollTo(0, 0)
      later()
    }
    const wake = () => {
      if (!document.hidden) {
        start()
        later()
      }
    }
    const off = () => connected(false)
    start()
    void refresh()
    addEventListener('hashchange', change)
    addEventListener('online', wake)
    addEventListener('offline', off)
    document.addEventListener('visibilitychange', wake)
    const i = window.setInterval(() => {
      if (!document.hidden) void refresh()
    }, 12000)
    return () => {
      alive.current = false
      clearInterval(i)
      clearTimeout(t)
      stream?.close()
      removeEventListener('hashchange', change)
      removeEventListener('online', wake)
      removeEventListener('offline', off)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [refresh, info.role])
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key === storage('cart')) {
        store(get('cart', []))
        remember(null)
      }
      if (e.key === storage('draft')) setDraft(get('draft', null))
    }
    addEventListener('storage', sync)
    return () => removeEventListener('storage', sync)
  }, [])
  function changeSeat(number: string, k = '') {
    const s = { number, k, start: now() }
    setSeat(s)
    put('seat', s, true)
  }
  function updateCart(l: Line[], undo = true) {
    if (pending && undo) {
      toast('有一笔订单等待核对，请先去餐篮处理。')
      return
    }
    remember(undo ? cart : null)
    store(l)
    put('cart', l)
  }
  function setPending(d: Draft | null) {
    if (!put('draft', d) && d) throw Error('无法保存重试凭据，请先允许本机存储。')
    setDraft(d)
  }
  const login = async () => {
    await refresh()
  }
  if (!menu)
    return (
      <div className="boot">
        <img src="/food/tao.png" alt="" />
        <h2>{online ? '正在打开菜单' : '与门店电脑断开了'}</h2>
        {!online && (
          <button className="primary" onClick={refresh}>
            重新连接
          </button>
        )}
      </div>
    )
  const value = {
    info,
    menu,
    orders,
    staff,
    member,
    page,
    owner: working(page),
    large,
    setLarge: (b: boolean) => {
      big(b)
      put('big', b)
    },
    online,
    version,
    message: msg,
    toast,
    issue,
    refresh,
    busy,
    run,
    cart,
    updateCart,
    canUndo: last !== null,
    undo: () => {
      if (last) updateCart(last, false)
    },
    seat,
    changeSeat,
    askText,
    setAskText,
    pending,
    setPending,
    login,
  }
  return (
    <Context.Provider value={value}>
      <div className={large ? 'app large' : 'app'}>
        {!online && (
          <button className="offline" onClick={refresh}>
            <AlertCircle />
            暂时离线，餐篮已保留。点此重连
          </button>
        )}
        {children}
        {msg && (
          <div role="status" className="toast" onClick={() => say('')}>
            {msg}
          </div>
        )}
      </div>
    </Context.Provider>
  )
}
export function Sheet({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const { message } = useShop()
  const atOpen = useRef(message)
  useEffect(() => {
    if (!message) atOpen.current = ''
  }, [message])
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      d.close()
      document.body.style.overflow = old
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'sheet wide' : 'sheet'}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="round" aria-label="关闭" onClick={close}>
            <X />
          </button>
        </div>
        {children}
        {message && message !== atOpen.current && (
          <div role="alert" className="in-sheet-notice">
            {message}
          </div>
        )}
      </section>
    </dialog>
  )
}
export function Stars({ value, change }: { value: number; change?: (n: number) => void }) {
  return (
    <span
      role={change ? 'group' : 'img'}
      aria-label={value ? value + ' 星' : '请选择星数'}
      className="stars"
    >
      {[1, 2, 3, 4, 5].map((i) =>
        change ? (
          <button
            type="button"
            aria-label={i + ' 星'}
            aria-pressed={value === i}
            key={i}
            onClick={() => change(i)}
          >
            <Star fill={value >= i ? 'currentColor' : 'none'} />
          </button>
        ) : (
          <Star key={i} fill={value >= i ? 'currentColor' : 'none'} />
        ),
      )}
    </span>
  )
}
export function Counter({
  qty,
  change,
  min = 1,
  max = 99,
  label = '份数',
}: {
  qty: number
  change: (n: number) => void
  min?: number
  max?: number
  label?: string
}) {
  return (
    <div className="counter">
      <button aria-label={'减少' + label} disabled={qty <= min} onClick={() => change(qty - 1)}>
        <Minus />
      </button>
      <b>{qty}</b>
      <button aria-label={'增加' + label} disabled={qty >= max} onClick={() => change(qty + 1)}>
        <Plus />
      </button>
    </div>
  )
}
export function Blank({
  title,
  hint,
  button,
  go,
}: {
  title: string
  hint?: string
  button?: string
  go?: () => void
}) {
  return (
    <div className="blank">
      <img src="/food/tao.png" alt="" />
      <h3>{title}</h3>
      {hint && <p>{hint}</p>}
      {go && (
        <button className="primary" onClick={go}>
          {button}
          <ChevronRight />
        </button>
      )}
    </div>
  )
}
export function useData<T>(path: string, initial: T) {
  const { version, issue } = useShop()
  const [data, set] = useState<T>(initial)
  useEffect(() => {
    let current = true
    if (path)
      void api<T>(path)
        .then((v) => {
          if (current) set(v)
        })
        .catch((e) => {
          if (current) issue(e)
        })
    return () => {
      current = false
    }
  }, [path, version, issue])
  return data
}
