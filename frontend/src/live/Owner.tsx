import { dishSeconds, durationText, timeGuide } from '../../../shared/cooking.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BellOff,
  BookOpen,
  Check,
  ChevronRight,
  ChefHat,
  Clock3,
  FileCheck2,
  Gift,
  ListFilter,
  LockKeyhole,
  MessageCircleHeart,
  NotebookTabs,
  Printer,
  QrCode,
  ReceiptText,
  RefreshCw,
  ScanLine,
  ShoppingBag,
  Sparkles,
  Store,
  Utensils,
  Users,
} from 'lucide-react'
import {
  api,
  Blank,
  code,
  get,
  modeLabel,
  money,
  now,
  put,
  Sheet,
  stageLabel,
  status,
  time,
  titleLine,
  to,
  useData,
  useShop,
  yuan,
  type Order,
  type Stage,
} from './state'
import { Cooking, isAndroid, startScan } from './Guest'
import { Talk } from './Talk'
import { Inventory, Books, Customers, Feedback } from './Manage'
import { Settings, Install, Proof, Audit } from './Device'
export function SignIn() {
  const { info, run, busy, page, login, toast } = useShop()
  const [pin, fill] = useState('')
  const [name, setName] = useState('1')
  const [pair, setPair] = useState(false)
  return (
    <div className="surface signin">
      <img src="/food/tao.png" alt="" />
      <h1>店长登录</h1>
      {info.account && !info.local && (
        <div className="row">
          <button
            className={pair ? 'ghost' : 'primary'}
            onClick={() => {
              setPair(false)
              fill('')
            }}
          >
            账号登录
          </button>
          <button
            className={pair ? 'primary' : 'ghost'}
            onClick={() => {
              setPair(true)
              fill('')
            }}
          >
            配对码
          </button>
        </div>
      )}
      {info.local || (info.account && !pair) ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void run(async () => {
              await api('login', { pin, name })
              fill('')
              await login()
            })
          }}
        >
          {info.account && (
            <label className="field">
              店长名
              <input
                value={name}
                autoComplete="username"
                maxLength={30}
                required
                onChange={(e) => setName(e.target.value)}
              />
            </label>
          )}
          {info.pin || info.account ? (
            <label className="field">
              {info.account ? '登录密码' : '店主口令'}
              <input
                type="password"
                autoComplete="current-password"
                value={pin}
                onChange={(e) => fill(e.target.value)}
                maxLength={80}
                required
              />
            </label>
          ) : page === 'scan' ? (
            <p>
              电脑负责接单，顾客用微信扫一扫打开菜单，无需安装。进入后由你手动开启同一 Wi-Fi 访问。
            </p>
          ) : (
            <p>当前是本机试用。可以从头演示点单、收款、备料和评价，不会写进营业账本。</p>
          )}
          <button className="primary full" disabled={busy} type="submit">
            <LockKeyhole />
            {info.account
              ? '登录店长工作台'
              : info.pin
                ? '进入店主端'
                : page === 'scan'
                  ? '准备微信点餐码'
                  : page === 'install'
                    ? '进入手机连接页'
                    : page === 'proof'
                      ? '打开复核材料'
                      : '进入试用工作台'}
          </button>
        </form>
      ) : (
        <>
          <p>在店内电脑的「连接手机」生成店长码或后厨码。输入 8 位数字，90 秒内有效。</p>
          <form
            onSubmit={(ev) => {
              ev.preventDefault()
              void run(async () => {
                const result = await api('login', { digits: pin })
                fill('')
                await login()
                to(result.role === 'kitchen' ? 'queue' : 'owner')
                toast(result.role === 'kitchen' ? '已进入后厨' : '店长登录成功')
              })
            }}
          >
            <label className="field">
              手机登录码
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                placeholder="8 位一次性登录码"
                value={pin}
                onChange={(ev) => fill(ev.target.value.replace(/\D/g, ''))}
              />
            </label>
            <button className="primary full" disabled={busy || pin.length !== 8}>
              登录工作台
            </button>
          </form>
          {isAndroid() && (
            <button className="primary full" onClick={startScan}>
              <ScanLine />
              扫描配对码
            </button>
          )}
        </>
      )}
      <button className="text full" onClick={() => to('menu')}>
        <ArrowLeft />
        返回顾客点餐
      </button>
    </div>
  )
}
type Totals = {
  income: number
  cost: number
  refund: number
  net: number
  bowls: number
  orders: number
}
export type Report = {
  daily: Totals
  week: Totals
  today: string
  day: string
  start: string
  rows: (Totals & { day: string })[]
  queue: { waiting: number; active: number; due: number }
  items: { name: string; units: number; total: number }[]
  inactive: { name: string; stock: number; sold_out: boolean }[]
  alerts: number
  entries: {
    id: number
    goods: string
    day: string
    quantity: number
    unit: string
    amount_cents: number
    created_at: number
    source: string
    voided: number
    why: string
  }[]
}
export function Metrics({ v }: { v: Totals }) {
  return (
    <div className="metrics">
      {(
        [
          ['收入', v.income],
          ['进货等支出', v.cost],
          ['退款', v.refund],
          ['账面净额', v.net],
        ] as const
      ).map(([k, x]) => (
        <div key={k}>
          <small>{k}</small>
          <strong>{money(x)}</strong>
        </div>
      ))}
    </div>
  )
}
export function Bars({ r }: { r: Report }) {
  const max = Math.max(...r.rows.map((x) => Math.max(x.cost + x.refund, x.income)), 100)
  return (
    <div className="barbox">
      <div className="row between wrap">
        <h3>近 7 天收支</h3>
        <small>
          <i className="light" />
          收入　
          <i className="light coral" />
          支出和退款
        </small>
      </div>
      <div className="bars">
        {r.rows.map((x) => (
          <div
            key={x.day}
            title={x.day + ' · 收入 ' + yuan(x.income) + ' · 支出和退款 ' + yuan(x.cost + x.refund)}
          >
            <strong>{x.income ? yuan(x.income) : '—'}</strong>
            <div>
              <i style={{ height: Math.max(2, (98 * x.income) / max) + '%' }} />
              <i style={{ height: Math.max(2, (98 * (x.cost + x.refund)) / max) + '%' }} />
            </div>
            <small>{x.day === r.today ? '今天' : x.day.slice(5)}</small>
          </div>
        ))}
      </div>
    </div>
  )
}
function Dashboard() {
  const { info, menu, staff } = useShop(),
    r = useData<Report | null>('manage/dashboard', null)
  if (!r) return <div className="surface">正在读取今日数据…</div>
  const shortcuts = [
    ['queue', '接单与收款', ChefHat],
    ['stock', '修改菜价', Utensils],
    ['books', '语音记账', NotebookTabs],
    ['feedback', '回复评价', MessageCircleHeart],
    ['members', '查看复购', Users],
    ['works', '海报图文', Printer],
    ...(info.local
      ? [
          ['install', '手机和桌码', QrCode],
          ['proof', '现场复核', FileCheck2],
        ]
      : []),
    ['manage', '门店设置', Store],
  ] as const
  return (
    <div className="stack">
      {info.ownerName && (
        <section className="surface">
          <div className="row between wrap">
            <b>
              店长 {info.ownerName} · {info.local ? '电脑后台' : '已连接电脑后台'}
            </b>
            <button className="text" onClick={() => to('manage')}>
              修改密码
            </button>
          </div>
          {info.initialPin && <small>当前使用初始密码，请及时修改。</small>}
          {info.local && (
            <p>
              {!info.phone
                ? '局域网未开启'
                : info.lastMenu
                  ? '手机最近读取菜单 · ' + time(info.lastMenu)
                  : info.lastPhone
                    ? '已收到设备请求，尚未读取菜单'
                    : '等待手机连接'}
            </p>
          )}
          <div className="row wrap">
            {info.local && (
              <button className="wechat-entry" onClick={() => to('scan')}>
                <QrCode />
                微信扫码点餐
              </button>
            )}
            <button className="primary" onClick={() => to('books')}>
              #18 记账备料
            </button>
            <button className="ghost" onClick={() => to('feedback')}>
              #19 评价回复
            </button>
            <button className="ghost" onClick={() => to('works')}>
              #20 海报图文
            </button>
            <button className="ghost" onClick={() => to('members')}>
              #21 复购助手
            </button>
          </div>
        </section>
      )}
      <section className="daily">
        <div className="row between">
          <div className="eyebrow">
            <i className="light" />
            {menu.open ? '接单中' : '暂停接单'} · {info.today}
          </div>
          <button onClick={() => to('manage')}>
            {info.trial ? '试用账本' : '营业账本'}
            <ChevronRight />
          </button>
        </div>
        <div className="todayrow">
          <div>
            <p>今日实收</p>
            <h1>{yuan(r.daily.income)}</h1>
          </div>
          <div>
            <p>账面净额</p>
            <h2>{money(r.daily.net)}</h2>
          </div>
        </div>
        <div className="todaybottom">
          <button onClick={() => to('queue')}>
            <b>{r.queue.waiting}</b>
            <small>待接单</small>
          </button>
          <button onClick={() => to('queue')}>
            <b>{r.queue.active}</b>
            <small>进行中</small>
          </button>
          <button onClick={() => to('queue')}>
            <b>{yuan(r.queue.due)}</b>
            <small>待收款</small>
          </button>
          <button onClick={() => to('feedback')}>
            <b>{r.alerts}</b>
            <small>差评待回</small>
          </button>
        </div>
      </section>
      <button className="prompt mobileask" onClick={() => to('helper')}>
        <img src="/food/tao.png" alt="" />
        <span>
          <b>问问小陶</b>
          <small>查收入、调菜价、看明天要备多少</small>
        </span>
        <ChevronRight />
      </button>
      <section className="surface shortcuts">
        {shortcuts.map(([id, name, Icon]: any) => (
          <button key={id} onClick={() => to(id)}>
            <i>
              <Icon />
            </i>
            {name}
          </button>
        ))}
      </section>
      <section className="surface">
        <div className="row between">
          <h3>当前订单</h3>
          <button className="text" onClick={() => to('queue')}>
            看全部
            <ChevronRight />
          </button>
        </div>
        {r.queue.active ? (
          staff
            .filter((o) => status(o.stage))
            .slice(0, 4)
            .map((o) => (
              <button onClick={() => to('queue')} className="row split widebutton" key={o.id}>
                <b>{o.pickup}</b>
                <span>{o.table_no} 桌</span>
                <span className={'badge ' + o.stage}>{stageLabel[o.stage]}</span>
                <span>{o.paid ? '已收' : yuan(o.charged)}</span>
                <ChevronRight />
              </button>
            ))
        ) : (
          <p>暂时没有待处理订单。顾客提交后，会在这里显示。</p>
        )}
      </section>
      <section className="surface">
        <Bars r={r} />
        <button className="text" onClick={() => to('books')}>
          查看账本与备料
          <ArrowRight />
        </button>
      </section>
      {!!r.inactive.length && (
        <section className="surface">
          <h3>留意库存</h3>
          <div className="pills">
            {r.inactive.map((x) => (
              <button onClick={() => to('stock')} key={x.name}>
                {x.name} · {x.sold_out ? '已售罄' : '余 ' + x.stock}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
const actions: Record<string, string> = {
  pending: 'preparing',
  preparing: 'ready',
  ready: 'completed',
}
const nextText: Record<string, string> = {
  pending: '接单制作',
  preparing: '已做好',
  ready: '确认取餐',
}
function Queue() {
  const { staff, info, busy, run, toast, refresh, online, menu } = useShop()
  const [filter, change] = useState('active'),
    [search, find] = useState(''),
    [dialog, show] = useState<{ o: Order; kind: string } | null>(null)
  const [reason, write] = useState(''),
    [confirm, tick] = useState(false),
    [restock, stock] = useState(false),
    [bell, mute] = useState(false)
  const [preview, view] = useState<Order | null>(null)
  const [printing, print] = useState<Order | null>(null)
  const seen = useRef<number[] | null>(null),
    ctx = useRef<AudioContext | null>(null)
  const owner = info.role === 'owner'
  const calls = staff.filter((o) => o.help && !o.help.handled)
  const ring = () => {
    if (!ctx.current) return
    const audio = ctx.current
    for (const [pitch, delay] of [
      [625, 0],
      [836, 0.17],
    ]) {
      const osc = audio.createOscillator(),
        gain = audio.createGain(),
        start = audio.currentTime + delay
      osc.frequency.value = pitch
      gain.gain.setValueAtTime(0.08, start)
      gain.gain.exponentialRampToValueAtTime(0.0002, start + 0.3)
      osc.connect(gain)
      gain.connect(audio.destination)
      osc.start(start)
      osc.stop(start + 0.31)
    }
  }
  useEffect(() => {
    const incoming = (x: Order) =>
      x.stage === 'pending' || (!!x.auto_ready && x.stage === 'preparing')
    const a = staff.filter(incoming).map((o) => o.id)
    if (seen.current && a.some((id) => !seen.current!.includes(id)) && bell) {
      ring()
      for (const o of staff.filter((x) => incoming(x) && !seen.current!.includes(x.id))) {
        if (isAndroid()) location.href = 'taoxianju://announce?no=' + o.pickup
        else if (window.speechSynthesis) {
          const voice = new SpeechSynthesisUtterance(
            '新订单，' +
              o.table_no +
              '桌，取餐号' +
              o.pickup +
              '，' +
              o.items.map((l) => l.name + l.quantity + '份').join('，'),
          )
          voice.lang = 'zh-CN'
          window.speechSynthesis.speak(voice)
        }
      }
      toast('有新单，注意口味备注')
    }
    seen.current = a
  }, [staff, bell])
  useEffect(
    () => () => {
      void ctx.current?.close()
    },
    [],
  )
  function sound() {
    if (!bell) {
      try {
        if (!ctx.current) ctx.current = new AudioContext()
        void ctx.current.resume()
        ring()
      } catch {
        toast('当前设备不支持提示音')
        return
      }
    }
    mute(!bell)
  }
  function ask(o: Order, kind: string) {
    show({ o, kind })
    tick(false)
    stock(false)
    write('')
  }
  function act(o: Order, action: string) {
    return run(async () => {
      await api('staff/order/' + o.id, { action, cents: o.charged, confirm, reason, restock })
      show(null)
      toast(
        o.pickup +
          ' · ' +
          ({ paid: '收款已入账', cancel: '已取消', refund: '已记退款' }[action] ||
            stageLabel[action as Stage]),
      )
    })
  }
  function test(o: Order, k: string) {
    return (
      k === 'all' ||
      (k === 'active' ? status(o.stage) : k === 'due' ? !o.paid && !o.reason : k === o.stage)
    )
  }
  const orders = staff.filter(
    (o) =>
      test(o, filter) &&
      (!search ||
        (o.pickup + ' ' + o.table_no + ' ' + o.items.map((l) => l.name).join(' ')).includes(
          search.trim(),
        )),
  )
  if (filter !== 'all') orders.sort((a, b) => a.id - b.id)
  const row = dialog?.o,
    kind = dialog?.kind
  return (
    <div className="stack">
      <section className="surface">
        {info.trial && (
          <div className="row between wrap quota-note">
            <div>
              <b>{menu.auto ? '自动接单 · 按菜品计时' : '手动接单'}</b>
              <small>试用演示，仅影响新订单。取餐后完成。</small>
            </div>
            {info.role === 'owner' && (
              <button
                className="ghost"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await api('manage/auto-kitchen', { enabled: !menu.auto })
                    toast(menu.auto ? '新订单已切换为手动接单' : '新订单已开启自动接单')
                  })
                }
              >
                {menu.auto ? '切换手动接单' : '开启自动接单'}
              </button>
            )}
          </div>
        )}
        <details className="prep-times" open={location.hash.endsWith('/times')}>
          <summary>菜品制作时间表 · {menu.items.length} 道</summary>
          <p>单份时间按已备好汤底、浇头和饮品估算，不含排队。{timeGuide}</p>
          <table>
            <thead>
              <tr>
                <th>菜品</th>
                <th>单份预计</th>
              </tr>
            </thead>
            <tbody>
              {menu.categories.flatMap((c) =>
                menu.items
                  .filter((d) => d.category_id === c.id)
                  .map((d) => (
                    <tr key={d.id}>
                      <td>{d.name}</td>
                      <td>{durationText(dishSeconds(d))}</td>
                    </tr>
                  )),
              )}
            </tbody>
          </table>
        </details>
        <p className={online ? 'positive' : 'red'}>
          {online ? '● 实时接单中' : '连接中断，正在重连'} ·{' '}
          {staff.filter((x) => x.stage === 'pending').length} 单待接 ·{' '}
          {bell
            ? isAndroid() || window.speechSynthesis
              ? '响铃及语音已开启'
              : '已开启响铃，本机无语音'
            : '开启响铃后请停留在此页'}
        </p>
        <div className="row between wrap">
          <div className="search">
            <input
              aria-label="查桌号或餐号"
              value={search}
              placeholder="桌号、取餐号、菜名"
              onChange={(e) => find(e.target.value)}
            />
          </div>
          <div className="row">
            <button className="ghost" onClick={sound}>
              {bell ? <Bell /> : <BellOff />}
              {bell ? '新单响铃' : '开启响铃'}
            </button>
            <button aria-label="刷新订单" className="round" onClick={refresh}>
              <RefreshCw />
            </button>
          </div>
        </div>
        <div className="tabs">
          {[
            ['active', '进行中'],
            ['pending', '待接单'],
            ['preparing', '制作中'],
            ['ready', '待取餐'],
            ['due', '未收款'],
            ['all', '近期全部'],
          ].map(([k, n]) => (
            <button key={k} className={filter === k ? 'on' : ''} onClick={() => change(k)}>
              {n} {staff.filter((o) => test(o, k)).length}
            </button>
          ))}
        </div>
      </section>
      {!!calls.length && (
        <section className="requests">
          <h3>桌边呼叫 · {calls.length}</h3>
          {calls.map((o) => (
            <div className="split row between wrap" key={o.id}>
              <div className="grow">
                <b>
                  {o.table_no} 桌 · {o.help!.issue}
                </b>
                <small>
                  {o.pickup} · {time(o.help!.created)} {o.help!.ack ? '已响应' : '顾客在等待'}
                </small>
              </div>
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await api('staff/order/' + o.id + '/help', {
                      id: o.help!.id,
                      done: !!o.help!.ack,
                    })
                    toast(o.help!.ack ? '已处理桌边请求' : '已通知顾客你会来处理')
                  })
                }
              >
                {o.help!.ack ? '处理完成' : '响应呼叫'}
              </button>
            </div>
          ))}
        </section>
      )}
      {!orders.length && <Blank title="这里暂无订单" hint="收到订单时，此页面会自动更新。" />}
      <div className="queuelist">
        {orders.map((o) => (
          <section className={'surface ticket ' + o.stage} key={o.id}>
            <div className="row between">
              <h2>
                {o.pickup}{' '}
                <small>
                  {o.table_no} 桌 · {modeLabel(o.mode)}
                </small>
              </h2>
              <b className={'badge ' + o.stage}>{stageLabel[o.stage]}</b>
            </div>
            <p className="small">
              {time(o.created_at, true)} · 后厨登记用时 {(o.elapsed_ms / 1000).toFixed(1)} 秒
            </p>
            <Cooking order={o} />
            {o.items.map((l, i) => (
              <div key={i} className="lineitem">
                <span>
                  {l.name}
                  <small>{l.spec}</small> {l.note && <em>{l.note}</em>}
                </span>
                <b>× {l.quantity}</b>
              </div>
            ))}
            <div className="dashed" />
            <div className="row between">
              <b className={o.paid ? 'positive' : 'red'}>
                {o.reason ? stageLabel[o.stage] : o.paid ? '已收款' : '待收款'} {yuan(o.charged)}
              </b>
              <button className="text" onClick={() => view(o)}>
                80mm 小票预览
              </button>
              {!isAndroid() && (
                <button
                  className="text"
                  onClick={() => {
                    print(o)
                    setTimeout(() => window.print(), 150)
                  }}
                >
                  <Printer />
                  打印小票
                </button>
              )}
            </div>
            {o.reason && <p>{o.reason}</p>}
            <div className="actionrow">
              {owner && !o.reason && (
                <button className="text" onClick={() => ask(o, o.paid ? 'refund' : 'cancel')}>
                  {o.paid ? '退款' : '取消'}
                </button>
              )}
              {owner && !o.paid && status(o.stage) && (
                <button className="gold" onClick={() => ask(o, 'paid')}>
                  确认收款
                </button>
              )}
              {status(o.stage) && (
                <button
                  className="primary"
                  disabled={busy || (o.stage === 'ready' && !o.paid)}
                  onClick={() => act(o, actions[o.stage])}
                >
                  {o.stage === 'ready' && !o.paid ? '待收款后取餐' : nextText[o.stage]}
                </button>
              )}
            </div>
          </section>
        ))}
      </div>
      {row && kind && (
        <Sheet
          title={
            row.pickup +
            ' · ' +
            ({ paid: '线下收款', cancel: '取消订单', refund: '登记退款' } as any)[kind]
          }
          close={() => show(null)}
        >
          <h2>
            {row.table_no} 桌 · {yuan(row.charged)}
          </h2>
          <p>{row.items.map((l) => l.name + ' × ' + l.quantity).join('、')}</p>
          {kind !== 'cancel' && (
            <div className="soft">
              {info.trial
                ? '试用账本，仅演示线下收退。'
                : '请先在线下完成收款或退款。此操作只更新店内账本。'}
            </div>
          )}
          {kind !== 'paid' && (
            <>
              <label className="field">
                原因
                <input
                  value={reason}
                  maxLength={50}
                  onChange={(e) => write(e.target.value)}
                  placeholder="请填写原因"
                />
              </label>
              {row.stage !== 'pending' && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={restock}
                    onChange={(e) => stock(e.target.checked)}
                  />
                  未消耗食材，退回限量库存
                </label>
              )}
            </>
          )}
          {kind !== 'cancel' && (
            <label className="check">
              <input type="checkbox" checked={confirm} onChange={(e) => tick(e.target.checked)} />
              {info.trial ? '模拟' : '已核对'}
              {kind === 'paid' ? '收到' : '退还'} {yuan(row.charged)}
            </label>
          )}
          <button
            className="primary full"
            disabled={
              busy || (kind !== 'cancel' && !confirm) || (kind !== 'paid' && !reason.trim())
            }
            onClick={() => act(row, kind)}
          >
            {kind === 'paid' ? '收款入账' : kind === 'refund' ? '记录退款' : '确定取消'}
          </button>
        </Sheet>
      )}
      {preview && (
        <Sheet title="80mm 小票预览" close={() => view(null)}>
          <div
            style={{
              width: '80mm',
              maxWidth: '100%',
              margin: 'auto',
              padding: '4mm',
              border: '1px dashed #999',
            }}
          >
            <h2>
              {preview.table_no} 桌 · {preview.pickup}
            </h2>
            <p>
              {modeLabel(preview.mode)} · {time(preview.created_at, true)}
            </p>
            {preview.items.map((l, i) => (
              <p key={i}>
                {titleLine(l)} × {l.quantity}　{yuan(l.quantity * l.price_cents)}
              </p>
            ))}
            <b>
              {preview.paid ? '已收' : '待收'} {yuan(preview.charged)}
            </b>
          </div>
        </Sheet>
      )}
      {printing && (
        <div className="print-only">
          <h2>陶仙居 {info.trial ? '· 试用' : ''}</h2>
          <h1>
            {printing.table_no} 桌 · {printing.pickup}
          </h1>
          <p>
            {modeLabel(printing.mode)}　{time(printing.created_at, true)}
          </p>
          {printing.items.map((l, i) => (
            <p key={i}>
              {titleLine(l)} × {l.quantity}　{yuan(l.quantity * l.price_cents)}
            </p>
          ))}
          <p>
            小计 {yuan(printing.total_cents)}　优惠 {yuan(printing.total_cents - printing.charged)}
          </p>
          <h2>
            {printing.paid ? '已收' : '待收'} {yuan(printing.charged)}
          </h2>
        </div>
      )}
    </div>
  )
}
export function Owner() {
  const { page } = useShop()
  switch (page) {
    case 'helper':
      return <Talk shop />
    case 'queue':
      return <Queue />
    case 'stock':
      return <Inventory />
    case 'books':
      return <Books />
    case 'members':
      return <Customers />
    case 'feedback':
      return <Feedback />
    case 'manage':
      return <Settings />
    case 'scan':
    case 'install':
      return <Install />
    case 'audit':
      return <Audit />
    case 'proof':
      return <Proof />
    default:
      return <Dashboard />
  }
}
