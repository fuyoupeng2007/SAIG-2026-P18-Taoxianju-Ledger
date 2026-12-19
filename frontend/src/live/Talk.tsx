import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  ArrowUp,
  Check,
  ChevronRight,
  Cpu,
  History,
  LoaderCircle,
  Mic,
  RefreshCcw,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react'
import Recorder from '../Recorder'
import { segments } from '../../../backend/service/entry.js'
import {
  api,
  checkLines,
  code,
  get,
  pic,
  put,
  Sheet,
  titleLine,
  to,
  total,
  useShop,
  yuan,
  type Answer,
  type Group,
  type Line,
  type Plan,
} from './state'
import { isAndroid, MiniCart } from './Guest'
declare global {
  interface Window {
    onTaoAudio?: (key: string, part: string, state: string) => void
  }
}
export function Voice({
  book = false,
  onText,
  disabled = false,
  lock,
}: {
  book?: boolean
  onText: (v: string) => void
  disabled?: boolean
  lock?: (b: boolean) => void
}) {
  const { info, issue } = useShop()
  const [state, show] = useState(''),
    [recording, set] = useState(false),
    [reading, setReading] = useState(false),
    [options, pick] = useState<string[]>([])
  const mounted = useRef(true),
    receive = useRef<(s: string) => void>(() => {}),
    id = useRef(''),
    buffer = useRef('')
  function update(b: boolean) {
    set(b)
    lock?.(b)
  }
  async function audio(b64: string) {
    setReading(true)
    lock?.(true)
    show('在门店电脑上识别…')
    pick([])
    try {
      const result = await api('voice', { audio: b64, book })
      if (!mounted.current) return
      onText(result.text)
      pick(result.alternatives)
      show((result.uncertain ? '请核对品名和数量' : '识别完成，文字可修改') + ' · ' + result.engine)
    } catch (e: any) {
      if (mounted.current) show(e.message || '无法识别，请再试。')
    } finally {
      if (mounted.current) {
        setReading(false)
        lock?.(false)
      }
    }
  }
  // Local PCM only. Browser speech services may upload audio.

  receive.current = audio
  useEffect(() => {
    mounted.current = true
    if (!isAndroid())
      return () => {
        mounted.current = false
      }
    const listener = (key: string, part: string, state: string) => {
      if (key !== id.current || !key) return
      if (state === 'part') {
        if (buffer.current.length < 3900000) buffer.current += part
        return
      }
      id.current = ''
      update(false)
      if (state === 'end') receive.current(buffer.current)
      else show(state === 'cancel' ? '录音已取消，未发送。' : '录音未完成，请检查麦克风权限。')
      buffer.current = ''
    }
    window.onTaoAudio = listener
    return () => {
      mounted.current = false
      if (window.onTaoAudio === listener) delete window.onTaoAudio
    }
  }, [])
  return (
    <div className="voice">
      {reading ? (
        <div className="row">
          <LoaderCircle className="spin" />
          <b>识别中</b>
        </div>
      ) : isAndroid() ? (
        <button
          className="green"
          disabled={recording || disabled}
          onClick={() => {
            const key = code()
            id.current = key
            buffer.current = ''
            show('')
            pick([])
            update(true)
            location.href = 'taoxianju://voice?key=' + key
          }}
        >
          <Mic />
          {recording ? '请在录音窗口操作' : '打开麦克风'}
        </button>
      ) : info.local ? (
        <Recorder busy={disabled || reading} onLock={update} onAudio={audio} message={show} />
      ) : (
        <p>手机网页可输入或粘贴听写文字。使用安卓直连版可手动录音，语音只送到本店电脑。</p>
      )}
      {state && <small className="voicestate">{state}</small>}
      {!!options.length && (
        <div className="pills">
          {options.map((t) => (
            <button key={t} onClick={() => onText(t)}>
              {t}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
const ownerPrompts = [
  '今天赚了多少',
  '明天下雨备多少',
  '还有几单没收钱',
  '卖了三碗热干面',
  '最近的差评',
  '热干面改成八元',
  '这周热干面卖了几碗',
  '还有哪些桌边呼叫',
]
const guestPrompts = ['两人 35 元，不辣配饮料', '热干面加卤蛋', '一个人，想喝热汤', '我的餐好了吗']
const links: Record<string, string> = {
  stock: '管理菜单',
  books: '看账本与备料',
  members: '看复购',
  feedback: '查看评价',
  queue: '前往接单',
  cart: '查看餐篮',
  menu: '前往菜单',
  orders: '查看订单',
  club: '查看会员卡',
}
function ChatInput({
  onSend,
  waiting,
  shop,
  reason,
  toggle,
  voice,
  changeVoice,
}: {
  onSend: (s: string) => void
  waiting: boolean
  shop: boolean
  reason: boolean
  toggle: () => void
  voice: boolean
  changeVoice: (b: boolean) => void
}) {
  const { online, info, menu } = useShop()
  const [value, fill] = useState(''),
    [record, lock] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)
  const submit = () => {
    if (waiting || record || !online || !value.trim()) return
    onSend(value.trim())
    fill('')
    changeVoice(false)
  }
  return (
    <div className="composer">
      {voice && (
        <Voice
          onText={(s) => {
            const parts = shop ? segments(s, menu.items) : []
            fill(
              parts.length > 1 && parts.some((x) => x.row)
                ? parts.map((x) => x.line).join('\n')
                : s,
            )
            setTimeout(() => ref.current?.focus(), 100)
          }}
          lock={lock}
          disabled={waiting}
        />
      )}
      <div className="entrybox">
        <button
          aria-label={voice ? '收起录音' : '语音输入'}
          className={'round ' + (voice ? 'active' : '')}
          disabled={record || waiting}
          onClick={() => changeVoice(!voice)}
        >
          {voice ? <X /> : <Mic />}
        </button>
        <textarea
          ref={ref}
          rows={Math.min(5, value.split('\n').length)}
          placeholder={shop ? '问点店里的事…' : '想吃什么，跟小陶说…'}
          aria-label="给小陶发消息"
          disabled={record}
          maxLength={shop ? 600 : 180}
          value={value}
          onChange={(e) => fill(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
          }}
        />
        <button
          aria-label="发送"
          className="send"
          disabled={waiting || record || !value.trim() || !online}
          onClick={submit}
        >
          <ArrowUp />
        </button>
      </div>
      <div className="fineprint">
        {shop || info.model.state !== 'missing' ? (
          <button aria-pressed={reason} onClick={toggle} className={reason ? 'selected' : ''}>
            <Cpu />
            {shop
              ? reason
                ? 'Codex 经营分析 · 开'
                : '仅本机回答'
              : reason
                ? '电脑深度回答'
                : '电脑快速回复'}
          </button>
        ) : (
          <span>门店工具可用</span>
        )}
        <span>{shop && reason ? '只发经营关键词和汇总，录音留本机' : '金额以结算为准'}</span>
      </div>
    </div>
  )
}
export function Talk({
  shop = false,
  side = false,
  showCart = true,
}: {
  shop?: boolean
  side?: boolean
  showCart?: boolean
}) {
  const {
    info,
    cart,
    menu,
    pending,
    updateCart,
    toast,
    busy,
    run,
    askText,
    setAskText,
    online,
    page,
  } = useShop()
  const tag = shop ? 'talk-owner' : 'talk'
  const [messages, log] = useState<Group[]>(() => get(tag, [], true)),
    [waiting, wait] = useState(false),
    [voice, changeVoice] = useState(false)
  const [reason, prefer] = useState(get(shop ? 'owner-codex' : 'reason', false)),
    [confirm, clear] = useState(false)
  const list = useRef<HTMLDivElement>(null),
    active = useRef(true),
    inflight = useRef(false)
  const saved = useRef<Group[]>(messages)
  function save(m: Group[]) {
    saved.current = m.slice(-36)
    put(tag, saved.current, true)
    if (active.current) log(saved.current)
  }
  const last = messages.at(-1)?.data
  const shortcuts = last?.actions?.length ? last.actions : shop ? ownerPrompts : guestPrompts
  const mark = (key: string) =>
    save(saved.current.map((p) => (p.key === key ? { ...p, done: true } : p)))
  async function say(s: string) {
    if (inflight.current || !s.trim() || !online) return
    inflight.current = true
    wait(true)
    const context = get<Plan | null>('plan', null, true)
    save([...saved.current, { who: 'me', say: s, key: code() }])
    try {
      const data = await api<Answer>('talk', {
        text: s,
        shop,
        reason: !shop && reason,
        codex: shop && reason,
        context: shop ? undefined : context || { lines: cart },
      })
      if (data.clear) put('plan', null, true)
      if (data.lines) put('plan', { lines: data.lines, prefs: data.prefs }, true)
      save([...saved.current, { who: 'tao', say: data.message, data, key: code() }])
    } catch (e: any) {
      save([
        ...saved.current,
        { who: 'tao', say: e.message + ' 可以点击上一条消息重试。', key: code() },
      ])
    } finally {
      inflight.current = false
      if (active.current) wait(false)
    }
  }
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  useEffect(() => {
    if (askText && !shop && !inflight.current) {
      setAskText('')
      void say(askText)
    }
  }, [askText])
  useEffect(() => {
    if (!list.current) return
    const div = list.current
    requestAnimationFrame(() => {
      div.scrollTop = div.scrollHeight
    })
  }, [messages, waiting, voice])
  function apply(g: Group, replace = false) {
    if (!g.data?.lines || g.done) return
    if (pending) {
      to('cart')
      return
    }
    const lines = replace ? g.data.lines : [...cart, ...g.data.lines]
    const problems = checkLines(lines, menu)
    if (problems.length) {
      toast(problems[0] + '，请重新搭配')
      return
    }
    updateCart(lines)
    mark(g.key)
    toast(replace ? '已按新搭配替换餐篮' : '搭配已加进餐篮，可继续改')
    put('plan', { lines, prefs: g.data.prefs }, true)
  }
  const entry = (g: Group) => {
    const d = g.data
    if (!d) return null
    const lines = d.lines
    const warnings = lines ? checkLines(lines, menu) : []
    const outdated = messages
      .slice(messages.indexOf(g) + 1)
      .some((m) => m.data?.lines || m.data?.clear)
    return (
      <>
        {lines && (
          <div className="plan">
            {lines.map((l, i) => {
              const food = menu.items.find((x) => x.id === l.menu_item_id)
              return (
                <div className="row" key={i}>
                  {food && <img src={pic(food)} alt="" />}
                  <div className="grow">
                    <b>
                      {l.name} × {l.quantity}
                    </b>
                    <small>{[l.spec, l.note].filter(Boolean).join(' · ')}</small>
                  </div>
                  <b>{yuan(l.price_cents * l.quantity)}</b>
                </div>
              )
            })}
            <div className="row between">
              <small>餐品合计 · 默认图由 AI 生成</small>
              <strong className="price">{yuan(total(lines))}</strong>
            </div>
            {g.done ? (
              <button className="text" onClick={() => to('cart')}>
                <Check />
                已放入餐篮
                <ChevronRight />
              </button>
            ) : outdated ? (
              <small>已更新搭配</small>
            ) : warnings.length ? (
              <small className="red">{warnings[0]}，请重新搭配</small>
            ) : (
              <>
                <button className="primary full" onClick={() => apply(g, cart.length > 0)}>
                  <ShoppingBag />
                  {cart.length ? '用这份替换餐篮' : '加入餐篮'}
                </button>
                {!!cart.length && (
                  <button className="text full" onClick={() => apply(g)}>
                    保留之前的菜，另外加入
                  </button>
                )}
              </>
            )}
          </div>
        )}
        {shop && (d.change || d.entry) && (
          <button
            className="primary full"
            disabled={busy || g.done}
            onClick={() =>
              run(async () => {
                if (d.entry) await api('manage/ledger', { ...d.entry, key: g.key })
                else await api('manage/menu', d.change)
                mark(g.key)
                toast(d.entry ? '已计入今日日报' : '菜单已更新')
                if (d.entry) to('books')
              })
            }
          >
            {g.done ? (
              <>
                <Check />
                已执行
              </>
            ) : d.entry ? (
              Array.isArray(d.entry.confirm) ? (
                '确认全部入账'
              ) : (
                '确认记一笔'
              )
            ) : (
              '确认修改菜单'
            )}
          </button>
        )}
        {d.open && links[d.open] && !lines && (
          <button className="text" onClick={() => to(d.open!)}>
            {links[d.open]}
            <ChevronRight />
          </button>
        )}
        <small className="method">
          {d.method}
          {d.elapsed ? ' · ' + (d.elapsed / 1000).toFixed(1) + ' 秒' : ''}
        </small>
      </>
    )
  }
  return (
    <section className={'talk ' + (side ? 'side' : 'central')}>
      <div className="talkhead">
        <img src="/food/tao.png" alt="" />
        <div className="grow">
          <h3>小陶{shop ? ' · 店务助手' : ' · 点餐助手'}</h3>
          <small>
            <i className={online ? 'light' : 'light off'} />
            {online ? '本机在线' : '暂时离线'} ·{' '}
            {shop && reason
              ? 'Codex + 本机记账'
              : info.model.state === 'missing'
                ? '门店工具'
                : info.model.name}
          </small>
        </div>
        {!!messages.length && (
          <button
            className="round"
            disabled={waiting}
            title="新对话"
            aria-label="新对话"
            onClick={() => clear(true)}
          >
            <RefreshCcw />
          </button>
        )}
      </div>
      <div className="history" ref={list} aria-live="polite">
        {!messages.length && (
          <div className="hello">
            <div className="ai-label">
              <Sparkles />
              {shop ? '掌柜好' : '你好呀'}
            </div>
            <h2>{shop ? '今天店里，\n想先看什么？' : '这一餐，\n我来帮你配。'}</h2>
            <p>
              {shop
                ? '查收支、看库存、估算明天的备料。要记账或调价，也可以直接和我说。'
                : '告诉我人数、口味和预算。搭配不合适，直接说要换什么。'}
            </p>
            <div className="ideas">
              {shortcuts.map((s) => (
                <button key={s} disabled={!online} onClick={() => say(s)}>
                  {s}
                  <ArrowRight />
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((g) =>
          g.who === 'me' ? (
            <button
              key={g.key}
              className="bubble mine"
              title="再问一次"
              disabled={waiting}
              onClick={() => say(g.say)}
            >
              {g.say}
            </button>
          ) : (
            <div className="bubble tao" key={g.key}>
              <div className="talkcopy">{g.say}</div>
              {entry(g)}
            </div>
          ),
        )}
        {waiting && (
          <div className="bubble tao">
            <LoaderCircle className="spin" /> 正在查菜单和门店记录…
          </div>
        )}
        {!!messages.length && !waiting && (
          <div className="pills ideasflow">
            {shortcuts.map((t) => (
              <button key={t} disabled={!online} onClick={() => say(t)}>
                {t}
              </button>
            ))}
          </div>
        )}
      </div>
      <ChatInput
        shop={shop}
        onSend={say}
        waiting={waiting}
        reason={reason}
        voice={voice}
        changeVoice={changeVoice}
        toggle={() => {
          prefer(!reason)
          put(shop ? 'owner-codex' : 'reason', !reason)
        }}
      />
      {showCart && !shop && page !== 'cart' && <MiniCart inline />}
      {confirm && (
        <Sheet title="开始新对话？" close={() => clear(false)}>
          <p>清除本次对话和上次搭配，保留已经选进餐篮的菜。</p>
          <button
            className="primary full"
            onClick={() => {
              save([])
              if (!shop) put('plan', null, true)
              clear(false)
            }}
          >
            开始新对话
          </button>
        </Sheet>
      )}
    </section>
  )
}
