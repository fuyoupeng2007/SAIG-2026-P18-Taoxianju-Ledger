import { useState, useRef, useEffect } from 'react'
import {
  Soup,
  Mic,
  Send,
  Plus,
  Minus,
  Volume2,
  ShoppingBag,
  ChevronRight,
  MessagesSquare,
} from 'lucide-react'
import {
  api,
  speak,
  useShop,
  type Line,
  type Order,
  type Menu,
  type Result,
  type Dish,
} from './store'
import { yuan, stages, hasSize, unitPrice } from '../../shared/menu.js'
import { Brand, Sheet } from './ui'
import { Bowl } from './art'
import { FILL_PROMPT_EVENT } from './Shell'

const initialPrompt = new URLSearchParams(location.search).get('q') || ''

const table = new URLSearchParams(location.search).get('table') || '01'
const tableNo = /^[A-Za-z0-9-]{1,8}$/.test(table) ? table : '01'
const same = (a: Line, b: Line) =>
  a.menu_item_id === b.menu_item_id && a.spec === b.spec && a.note === b.note
export default function Customer() {
  const [elder, toggle] = useState(false),
    [cat, choose] = useState(0),
    [take, out] = useState(false)
  const [text, write] = useState(initialPrompt),
    [answer, reply] = useState<Result>(),
    [hint, say] = useState(initialPrompt ? '已填入示例指令，点击发送体验问询' : '')
  const [cart, setCart] = useState<Line[]>([]),
    [checkout, open] = useState(false),
    [notice, warn] = useState('')
  const [busy, wait] = useState(false),
    [done, finish] = useState<Order>(),
    [specs, change] = useState<Record<number, Line['spec']>>({})
  const scan = useRef(Math.round(performance.timeOrigin)),
    query = useRef(0)
  useEffect(() => {
    const onFill = (e: Event) => {
      const value = (e as CustomEvent<string>).detail
      if (typeof value === 'string' && value.trim()) {
        write(value)
        say('已填入示例指令，点击发送即可体验')
      }
    }
    window.addEventListener(FILL_PROMPT_EVENT, onFill)
    return () => window.removeEventListener(FILL_PROMPT_EVENT, onFill)
  }, [])
  const { menu, online, update } = useShop('order', (type, data) => {
    if (type === 'reconnected' && done) {
      api<Order[]>('orders')
        .then((history) => {
          const fresh = history.find((o) => o.id === done.id)
          if (fresh)
            finish((old) =>
              old?.id === fresh.id &&
              Object.keys(stages).indexOf(old.status) <
                Object.keys(stages).indexOf(fresh.status)
                ? fresh
                : old,
            )
        })
        .catch(() => {})
    }
    if (type === 'order_status_updated') {
      finish((x) => (x?.id === data.id ? data : x))
      return
    }
    if (type !== 'menu_updated' || !cart.length) return
    const next: Line[] = []
    const alerts = new Set<string>()
    for (const line of cart) {
      const fresh = (data as Menu).items.find((i) => i.id === line.menu_item_id)
      if (
        !fresh ||
        fresh.sold_out ||
        (!hasSize(fresh) && line.spec !== '标准')
      ) {
        alerts.add(
          line.name +
            (fresh?.sold_out ? '已售罄' : '已调整') +
            '，已移出餐篮。',
        )
        continue
      }
      const price = unitPrice(fresh, line.spec)
      if (price !== line.price_cents || line.name !== fresh.name)
        alerts.add(fresh.name + '信息已变更，请确认新价格 ' + yuan(price))
      next.push({ ...line, name: fresh.name, price_cents: price })
    }
    if (alerts.size) {
      setCart(next)
      warn([...alerts].join(' '))
      if (!next.length) open(false)
    }
  })
  const total = cart.reduce((n, x) => n + x.price_cents * x.quantity, 0)
  const count = cart.reduce((n, x) => n + x.quantity, 0)
  function add(lines: Line[], delta?: number) {
    setCart((old) => {
      const next = [...old]
      for (const line of lines) {
        const i = next.findIndex((c) => same(c, line))
        if (i < 0) next.push(line)
        else
          next[i] = {
            ...line,
            quantity: Math.min(99, next[i].quantity + (delta ?? line.quantity)),
          }
      }
      return next.filter((x) => x.quantity > 0)
    })
  }
  async function ask(message: string) {
    if (!message.trim()) return
    const id = ++query.current
    try {
      say('')
      const result = await api<Result>('agent/chat', 'POST', { message })
      if (query.current === id) {
        reply(result)
        write('')
      }
    } catch {
      say('暂时无法问询，请直接选菜。')
    }
  }
  function mic() {
    const SR =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition
    const fallback = () => say('本机语音不可用，请点上方常用语或打字。')
    if (!SR || !('processLocally' in SR.prototype)) return fallback()
    try {
      const rec = new SR()
      rec.lang = 'zh-CN'
      rec.processLocally = true
      rec.onerror = fallback
      rec.onresult = (e: any) => ask(e.results[0][0].transcript)
      rec.start()
      say('请说出要点的菜…')
    } catch {
      fallback()
    }
  }
  async function submit() {
    if (busy || !cart.length) return
    wait(true)
    try {
      const order = await api<Order>('orders', 'POST', {
        items: cart,
        mode: take ? 'takeaway' : 'dine_in',
        table_no: tableNo,
        scan_started_at: scan.current,
        version: menu.version,
        expected_total_cents: total,
      })
      finish(order)
      setCart([])
      open(false)
      scan.current = Date.now()
      reply(undefined)
    } catch (e: any) {
      warn(
        e.code === 'ITEM_SOLD_OUT'
          ? '菜品已售罄，请重新确认。'
          : e.menu
            ? '菜单已更新，请核对后重新提交。'
            : '未确认下单结果，请联系店员核实。',
      )
      if (e.menu) update(e.menu)
    } finally {
      wait(false)
    }
  }
  function lineFor(item: Dish): Line {
    const spec = hasSize(item) ? specs[item.id] || '标准' : '标准'
    return {
      menu_item_id: item.id,
      quantity: 1,
      spec,
      name: item.name,
      price_cents: unitPrice(item, spec),
      note: '',
    }
  }
  function controls(l: Line) {
    const n = cart.find((c) => same(c, l))?.quantity
    return (
      <div className="controls flex items-center gap-2">
        {!!n && (
          <>
            <button
              aria-label={'减少' + l.name}
              onClick={() => {
                if (count === 1) open(false)
                add([l], -1)
              }}
            >
              <Minus />
            </button>
            <b>{n}</b>
          </>
        )}
        <button
          aria-label={'加入' + l.name}
          className="primary"
          onClick={() => add([l], 1)}
        >
          <Plus />
        </button>
      </div>
    )
  }
  return (
    <main className={'customer ' + (elder ? 'elder' : '')}>
      <header className="row">
        <Brand />
        <button
          aria-pressed={elder}
          className="elderBtn"
          onClick={() => toggle(!elder)}
        >
          {elder ? '恢复标准版' : '长辈大字版'}
        </button>
      </header>
      {elder && <div className="steps">① 选餐　② 核对　③ 下单</div>}
      <section className="welcome">
        <div>
          <span>武汉过早 · {tableNo} 号桌</span>
          <h1>今天吃碗么事？</h1>
          <div className="switch">
            {['堂食', '打包'].map((x, i) => (
              <button
                key={x}
                aria-pressed={+take === i}
                onClick={() => out(!!i)}
              >
                {x}
              </button>
            ))}
          </div>
        </div>
        <Bowl />
        <span className="absolute bottom-2 right-4">AI 生成</span>
      </section>
      {!online && <p role="status">正在连接面馆…</p>}
      {done && (
        <div className="success">
          订单 #{done.id} · {stages[done.status]} · {yuan(done.total_cents)}
        </div>
      )}
      <section className="assistant panel">
        <div className="row">
          <h3>
            <MessagesSquare /> 问问掌柜
          </h3>
          <button
            className="link"
            onClick={() => {
              if (
                !speak(
                  menu.items
                    .filter((i) => !i.sold_out)
                    .map((i) => i.name + yuan(i.price_cents).slice(1) + '元')
                    .join('。'),
                )
              )
                say('本机不支持朗读，请查看下方菜单。')
            }}
          >
            <Volume2 />
            朗读菜单
          </button>
        </div>
        <div className="phrases">
          {[
            '问菜单',
            '听推荐',
            '长辈推荐',
            ...(elder ? ['来碗炸酱面', '吃点清淡的', '不要辣'] : []),
          ].map((x) => (
            <button key={x} onClick={() => ask(x)}>
              {x}
            </button>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            ask(text)
          }}
        >
          <button type="button" aria-label="语音输入" onClick={mic}>
            <Mic />
          </button>
          <input
            aria-label="问掌柜"
            value={text}
            onChange={(e) => write(e.target.value)}
            maxLength={300}
            placeholder="两碗炸酱面，加个卤蛋"
          />
          <button className="primary" aria-label="发送">
            <Send />
          </button>
        </form>
        {hint && <p>{hint}</p>}
        {answer && (
          <div className="answer" aria-live="polite">
            {answer.version !== menu.version ? (
              '菜单已更新，请重新问掌柜。'
            ) : (
              <>
                <p>{answer.reply}</p>
                {answer.cards.map((c, i) => (
                  <div className="row" key={i}>
                    <span>
                      {c.name} {c.spec} ×{c.quantity} {c.note}{' '}
                      <b>{yuan(c.price_cents * c.quantity)}</b>
                    </span>
                    <button onClick={() => add([c])}>加购</button>
                  </div>
                ))}
                {answer.intent === 'order' && answer.cards.length > 1 && (
                  <button
                    className="primary w-full"
                    onClick={() => add(answer.cards)}
                  >
                    全部加入餐篮
                  </button>
                )}
              </>
            )}
            <button className="link" onClick={() => reply(undefined)}>
              收起
            </button>
          </div>
        )}
      </section>
      <nav className="tabs">
        {[{ id: 0, name: '全部' }, ...menu.categories].map((c) => (
          <button
            key={c.id}
            aria-pressed={cat === c.id}
            onClick={() => choose(c.id)}
          >
            {c.name}
          </button>
        ))}
      </nav>
      {menu.items
        .filter((i) => !cat || i.category_id === cat)
        .map((item) => {
          const line = lineFor(item)
          return (
            <article className="dish" key={item.id}>
              <div className="thumb">
                {item.photo != null ? (
                  <div className="relative">
                    <img
                      className="w-full aspect-square object-contain rounded-lg"
                      src={'/api/dish-image/' + item.id + '?v=' + item.version}
                      alt={item.name}
                    />
                    {item.photo === 1 && (
                      <span className="absolute left-0 bottom-0 text-white bg-black/80 text-xs px-1">
                        AI 生成
                      </span>
                    )}
                  </div>
                ) : (
                  <>
                    <Bowl id={item.id} />
                    <span className="text-center text-xs">AI 生成</span>
                  </>
                )}
              </div>
              <div className="grow">
                <h3>{item.name}</h3>
                <p>{item.description}</p>
                {hasSize(item) && (
                  <select
                    aria-label={item.name + '规格'}
                    value={line.spec}
                    onChange={(e) =>
                      change({
                        ...specs,
                        [item.id]: e.target.value as Line['spec'],
                      })
                    }
                  >
                    <option>小份</option>
                    <option>标准</option>
                    <option>大份</option>
                  </select>
                )}
                <div className="row">
                  <strong className="price">{yuan(line.price_cents)}</strong>
                  {item.sold_out ? <b>已售罄</b> : controls(line)}
                </div>
              </div>
            </article>
          )
        })}
      <footer className="basket row">
        <ShoppingBag />
        <div className="grow">
          {count ? count + ' 份 · ' : ''}
          <b className="price">{yuan(total)}</b>
        </div>
        <button
          className="primary"
          disabled={!count}
          onClick={() => open(true)}
        >
          去核对
          <ChevronRight />
        </button>
      </footer>
      {checkout && (
        <Sheet
          title={tableNo + ' 号桌 · ' + (take ? '打包' : '堂食')}
          close={() => open(false)}
        >
          {cart.map((l, i) => (
            <div className="row line" key={i}>
              <div>
                {l.name} {l.spec} {l.note}
                <p>{yuan(l.price_cents * l.quantity)}</p>
              </div>
              {controls(l)}
            </div>
          ))}
          <button
            disabled={busy || !online || !count}
            className="primary w-full mt-4"
            onClick={submit}
          >
            <Soup />
            确认下单 · {yuan(total)}
          </button>
        </Sheet>
      )}
      {notice && (
        <Sheet title="点单提醒" close={() => warn('')}>
          <p>{notice}</p>
          <button className="primary w-full mt-4" onClick={() => warn('')}>
            知道了
          </button>
        </Sheet>
      )}
    </main>
  )
}
