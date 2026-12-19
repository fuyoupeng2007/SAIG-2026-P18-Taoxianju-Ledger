import { useState } from 'react'
import { Desk, Metrics } from './Desk'
import { yuan } from '../../shared/menu.js'

const money = (v: number) => (v < 0 ? '−' : '') + yuan(Math.abs(v))
type Row = { day: string; income: number; cost: number; bowls: number }
type Line = {
  id: number
  day: string
  goods: string
  quantity: number
  unit: string
  amount_cents: number
  demo: number
}
type Book = {
  today: string
  day: string
  start: string
  rows: Row[]
  entries: Line[]
  empty: boolean
}
export default function Ledger() {
  const [name, N] = useState(''),
    [pass, P] = useState(''),
    [token, T] = useState(''),
    [data, D] = useState<Book>(),
    [msg, M] = useState(''),
    [text, X] = useState(''),
    [line, L] = useState<Line>(),
    [tab, A] = useState(0),
    [weather, W] = useState('晴'),
    [busy, B] = useState(false)
  const [recording, lock] = useState(false),
    [picks, options] = useState<string[]>([])
  async function request(path: string, body?: object, key = token) {
    const r = await fetch('/api/book' + path, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const result = await r.json()
    if (!r.ok) {
      if (result.code === 'LOCKED') reset()
      throw Error(result.code)
    }
    return result
  }
  function reset() {
    options([])
    T('')
    D(undefined)
    X('')
    P('')
    L(undefined)
    M('')
    A(0)
  }
  async function act(fn: () => Promise<void>, fromMic = false) {
    if (busy || (recording && !fromMic)) return
    B(true)
    M('')
    try {
      await fn()
    } catch (e: any) {
      M(
        (
          {
            QUIET: '声音太小或没有说话，请靠近麦克风重试。',
            VOICE: '未听清整笔，请重录或直接修改文字。',
            ENGINE: '请检查 Windows 中文离线语音组件。',
            CREDENTIALS: '账号至少两字，口令至少八位',
            DENIED: '账号或口令不符',
            EXISTS: '账号已注册',
            CHANGED: '价格有变化，请重新解析',
            PARSE: '请按示例说出一笔，采购请带总金额',
            LOCKED: '请重新登录',
          } as Record<string, string>
        )[e.message] || '未能完成，请核对输入或改用文字',
      )
    } finally {
      B(false)
    }
  }
  function auth(create: boolean) {
    act(async () => {
      const { token: key } = await request('/auth', {
        login: name,
        password: pass,
        create,
      })
      P('')
      D(await request('', undefined, key))
      T(key)
    })
  }
  if (!data)
    return (
      <Desk no="18" title="收工账本" sub="一笔一核对，明早备料有依据。">
        <section className="panel compact">
          <h2>进入店主账户</h2>
          <p>账目仅对当前账户可见，演示请新建临时账号，账号至少 2 字，口令至少 8 位，请勿使用真实密码。</p>
          <label>
            店主账号
            <input value={name} onChange={(e) => N(e.target.value)} />
          </label>
          <label>
            口令
            <input
              type="password"
              value={pass}
              onChange={(e) => P(e.target.value)}
            />
          </label>
          <div className="strip">
            <button className="primary" onClick={() => auth(false)}>
              登录
            </button>
            <button onClick={() => auth(true)}>创建账户</button>
          </div>
          {msg && <p className="warn">{msg}</p>}
        </section>
      </Desk>
    )
  const book = data,
    day = book.rows[6],
    week = book.rows.reduce(
      (r, x) => ({
        income: r.income + x.income,
        cost: r.cost + x.cost,
        bowls: r.bowls + x.bowls,
      }),
      { income: 0, cost: 0, bowls: 0 },
    )
  const sums = tab === 0 ? day : week,
    days = book.rows.filter((r) => r.income || r.cost).length
  const factor = weather === '晴' ? 100 : weather === '小雨' ? 90 : 80
  const bowls = Math.ceil(((week.bowls / Math.max(1, days)) * factor) / 100)
  const fish = Math.ceil(
    ((book.entries
      .filter((l) => l.goods === '鱼籽炸酱面' && l.amount_cents > 0)
      .reduce((n, l) => n + l.quantity, 0) /
      Math.max(days, 1)) *
      factor) /
      100,
  )
  async function preview(t: string) {
    options([])
    L(undefined)
    X(t)
    L(await request('/entry', { text: t }))
  }
  return (
    <Desk
      no="18"
      title="收工账本"
      sub={name + '　·　' + book.day + '　／　武汉时间　·　仅本人可见'}
      action={
        <button
          disabled={busy || recording}
          onClick={() =>
            act(async () => {
              await request('/logout', {})
              reset()
            })
          }
        >
          退出
        </button>
      }
    >
      <div className="row">
        <div className="strip">
          {['当日流水', '七日周报', '次日备料'].map((s, i) => (
            <button
              key={s}
              disabled={recording || busy}
              aria-pressed={i === tab}
              onClick={() => A(i)}
            >
              {s}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="date"
            aria-label="报表日期"
            value={book.day}
            max={book.today}
            onChange={(e) => {
              let date = e.target.value
              if (date) act(async () => D(await request('?day=' + date)))
            }}
          />
          <button onClick={() => act(async () => D(await request('')))}>
            今天
          </button>
        </div>
      </div>
      {msg && (
        <div role="status" className="hint">
          {msg}
        </div>
      )}
      {book.empty && (
        <div className="hint row">
          新账本可选导入 30 天模拟流水，建议使用专用演示账号。
          <button
            onClick={() =>
              act(async () => {
                await request('/seed', {})
                D(await request(''))
              })
            }
          >
            导入模拟流水
          </button>
        </div>
      )}
      <Metrics
        items={[
          [tab ? '七日收入' : '当日收入', money(sums.income)],
          ['采购支出', money(sums.cost)],
          ['收支差额', money(sums.income - sums.cost)],
          ['面食销量', sums.bowls + ' 碗'],
        ]}
      />
      <div className="cols">
        <div className="panel">
          {tab === 0 ? (
            <>
              <h2>口述记账 · 记入今天</h2>
              <p>
                每次一笔，销售按菜单计价，采购请说总额。可用浏览器语音识别，音频可能由浏览器服务处理。也可直接输入文字。
              </p>
              <button disabled={busy||recording} onClick={()=>{
  const Speech=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition
  if(!Speech){M('当前浏览器不支持语音，请使用下方文字输入。');return}
  const mic=new Speech();mic.lang='zh-CN'
  mic.onend=()=>lock(false)
  mic.onerror=()=>M('语音识别不可用，请使用文字输入。')
  mic.onresult=(e:any)=>act(async()=>{await preview(e.results[0][0].transcript.replace(/[。，]/g,''))},true)
  mic.start();lock(true)
 }}>{recording?'正在听，请说一笔账…':'语音记账'}</button>
 {picks.length > 1 && (
                <div className="strip">
                  {picks.map((s) => (
                    <button
                      key={s}
                      disabled={busy || recording}
                      aria-pressed={s === text}
                      onClick={() =>
                        act(async () => {
                          await preview(s)
                          options(picks)
                        })
                      }
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
              <div className="strip">
                {['卖了三碗热干面', '买了十斤面条五十元'].map((s) => (
                  <button key={s} onClick={() => act(() => preview(s))}>
                    {s}
                  </button>
                ))}
              </div>
              <textarea
                disabled={busy || recording}
                aria-label="口述内容"
                placeholder="卖了五碗炸酱面"
                value={text}
                onChange={(e) => {
                  X(e.target.value)
                  L(undefined)
                  options([])
                }}
              />
              <div className="strip">
                <button
                  disabled={busy || recording}
                  onClick={() => act(() => preview(text))}
                >
                  解析文字
                </button>
              </div>
              {line && (
                <div className="hint">
                  <h3>
                    {line.goods} · {line.quantity}
                    {line.unit}　{money(line.amount_cents)}
                  </h3>
                  <button
                    disabled={busy || recording}
                    className="primary w-full mt-4"
                    onClick={() =>
                      act(async () => {
                        await request('/entry', { text, confirm: line })
                        L(undefined)
                        options([])
                        X('')
                        D(await request(''))
                        M('已入账，请核对右侧流水')
                      })
                    }
                  >
                    确认入账
                  </button>
                </div>
              )}
              <small>本机中文识别支持常用菜品及进货短句。录音不留存。</small>
            </>
          ) : (
            <>
              <h2>七日明细</h2>
              <p>
                {book.start} 至 {book.day}　·　收入 / 支出 / 碗数
              </p>
              {book.rows.map((r) => (
                <div key={r.day} className="entry">
                  <div className="row">
                    <b>{r.day.slice(5)}</b>
                    <span>
                      {money(r.income)}　/　{money(r.cost)}　/　{r.bowls} 碗
                    </span>
                  </div>
                  <div
                    className="chart"
                    style={{
                      width:
                        (r.income /
                          Math.max(1, ...book.rows.map((x) => x.income))) *
                          100 +
                        '%',
                    }}
                  />
                </div>
              ))}
            </>
          )}
        </div>
        <div className="panel">
          {tab === 2 ? (
            <>
              <h2>明早要备多少？</h2>
              <p>手动选择次日天气，按客流假设调整。</p>
              <div className="strip">
                {['晴', '小雨', '大雨'].map((x) => (
                  <button
                    key={x}
                    aria-pressed={x === weather}
                    onClick={() => W(x)}
                  >
                    {x}
                  </button>
                ))}
              </div>
              <div className="hint">
                近七日有流水 {days} 天，共售 {week.bowls} 碗。日均乘 {factor}%
                向上取整，建议备 <b>{bowls} 碗</b>。其中鱼籽面按自身销量估算{' '}
                {fish} 碗。
              </div>
              {['面条 · 每碗 150 克', '鱼籽 · 每碗鱼籽面 20 克'].map((s, i) => (
                <div key={s} className="row entry">
                  {s}
                  <strong className="money">
                    {i ? fish * 20 : bowls * 150} 克
                  </strong>
                </div>
              ))}
              <p>
                晴天按常量，小雨减一成，大雨减两成。系数和配方为演示假设，采购前请扣除余料。
              </p>
            </>
          ) : (
            <>
              <h2>{tab ? '七日' : '当日'}收支记录</h2>
              {!sums.income && !sums.cost && (
                <p>暂无记录，试着记一笔或切换七日周报。</p>
              )}
              {book.entries
                .filter((x) => tab || x.day === book.day)
                .map((l) => (
                  <div className="entry row" key={l.id}>
                    <span>
                      {l.day.slice(5)}　{l.goods} × {l.quantity}
                      {l.unit} {l.demo ? '· 模拟' : ''}
                    </span>
                    <b className="money">{money(l.amount_cents)}</b>
                  </div>
                ))}
            </>
          )}
        </div>
      </div>
    </Desk>
  )
}
