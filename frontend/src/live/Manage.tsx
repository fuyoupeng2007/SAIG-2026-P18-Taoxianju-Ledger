import { offers, visitOffers } from '../../../shared/club.js'
import { Plan, Weeks, Draft } from '../../../shared/Reports.jsx'
import { useState, useEffect, useRef, type ChangeEvent } from 'react'
import {
  BookOpen,
  Check,
  ChevronRight,
  Clipboard,
  Download,
  Edit3,
  FileImage,
  Gift,
  ImagePlus,
  Mail,
  PenLine,
  Plus,
  RefreshCw,
  Search,
  Send,
  Star,
  Trash2,
  UploadCloud,
  Users,
  Utensils,
} from 'lucide-react'
import {
  api,
  Blank,
  code,
  get,
  money,
  now,
  pic,
  put,
  Sheet,
  Stars,
  time,
  to,
  useData,
  useShop,
  yuan,
  type Dish,
  type RecordItem,
} from './state'
import { isAndroid, Picture } from './Guest'
import { Voice } from './Talk'
import { Bars, Metrics, type Report } from './Owner'
async function resize(file: File) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 20 * 1024 * 1024)
    throw Error('请选择 20 MB 以内的 JPG、PNG 或 WebP 图片')
  const img = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas'),
      ratio = Math.min(1, 1400 / Math.max(img.width, img.height))
    canvas.width = Math.max(1, Math.round(img.width * ratio))
    canvas.height = Math.max(1, Math.round(img.height * ratio))
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fffaf0'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const v = canvas.toDataURL('image/jpeg', 0.87)
    if (v.length > 2700000) throw Error('图片较大，请换一张再试')
    return v
  } finally {
    img.close()
  }
}
function FoodForm({ food, close }: { food?: Dish; close: () => void }) {
  const { menu, run, busy, toast } = useShop()
  const [name, setName] = useState(food?.name || ''),
    [description, desc] = useState(food?.description || ''),
    [category_id, cat] = useState(food?.category_id || 1),
    [price, change] = useState(food ? String(food.price_cents / 100) : ''),
    [daily, repeat] = useState(food?.daily_limit != null || food?.stock == null),
    [stock, left] = useState(
      food?.daily_limit != null
        ? String(food.daily_limit)
        : food?.stock != null
          ? String(food.stock)
          : '',
    ),
    [sold_out, off] = useState(food?.manual === true)
  const [photoData, image] = useState<string | null | undefined>(),
    [authorized, agree] = useState(false),
    [ai, label] = useState(false),
    [working, resizeBusy] = useState(false),
    [removing, remove] = useState(false),
    [err, show] = useState('')
  async function pick(file?: File) {
    if (!file) return
    resizeBusy(true)
    show('')
    try {
      image(await resize(file))
      agree(false)
      label(false)
    } catch (e: any) {
      show(e.message || '未能读取图片，请改用 JPG')
    } finally {
      resizeBusy(false)
    }
  }
  const valid =
    !!name.trim() &&
    /^\d{1,4}(\.\d{1,2})?$/.test(price) &&
    +price > 0 &&
    (!stock || (/^\d{1,6}$/.test(stock) && +stock <= 100000)) &&
    (!photoData || authorized)
  const save = () =>
    run(async () => {
      show('')
      try {
        await api(
          'manage/menu',
          removing
            ? { id: food?.id, version: food?.version, remove: true }
            : {
                id: food?.id,
                version: food?.version,
                name,
                description,
                category_id,
                price_cents: Math.round(+price * 100),
                daily_limit: daily && stock !== '' ? +stock : null,
                stock: daily || stock === '' ? null : +stock,
                sold_out,
                photoData,
                authorized,
                ai,
              },
        )
        toast(removing ? '已下架，保留旧订单' : name + ' 已保存')
        close()
      } catch (e: any) {
        show(e.message)
      }
    })
  return (
    <Sheet title={removing ? '下架这道菜？' : food ? '编辑菜品' : '新增菜品'} close={close}>
      {removing ? (
        <>
          <p>顾客将看不到「{food?.name}」。历史订单会保留原价和原菜名。</p>
          <button className="danger full" disabled={busy} onClick={save}>
            确认下架
          </button>
          <button className="text full" onClick={() => remove(false)}>
            返回编辑
          </button>
        </>
      ) : (
        <>
          <div className="foodsummary">
            {photoData ? (
              <img className="pic" alt="准备替换的餐品图" src={photoData} />
            ) : food && photoData === undefined ? (
              <Picture d={food} />
            ) : (
              <img
                className="pic"
                alt="默认插画"
                src={'/food/' + (food && food.id <= 24 ? food.id : 'tao') + '.png'}
              />
            )}
            <div>
              <label className="ghost button">
                <ImagePlus />
                选择餐品图片
                <input
                  className="hiddenInput"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    void pick(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
              <small>JPG、PNG、WebP，自动缩放</small>
              {(photoData || (food && food.photo !== null)) && (
                <button className="text" onClick={() => image(null)}>
                  恢复默认插画
                </button>
              )}
            </div>
          </div>
          {photoData && (
            <div className="soft">
              <label className="check">
                <input
                  type="checkbox"
                  checked={authorized}
                  onChange={(e) => agree(e.target.checked)}
                />
                本人拍摄或已获授权，无未授权肖像
              </label>
              <label className="check">
                <input type="checkbox" checked={ai} onChange={(e) => label(e.target.checked)} />
                AI 生成图片，向顾客显示标识
              </label>
            </div>
          )}
          <label className="field">
            餐品名称
            <input value={name} maxLength={28} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            配料与口味
            <input
              value={description}
              maxLength={250}
              onChange={(e) => desc(e.target.value)}
              placeholder="例如 鸡蛋、青菜 · 清淡不辣"
            />
          </label>
          <label className="field">
            分类
            <select value={category_id} onChange={(e) => cat(+e.target.value)}>
              {menu.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <div className="formgrid">
            <label className="field">
              标准价（元）
              <input
                inputMode="decimal"
                value={price}
                onChange={(e) => change(e.target.value)}
                placeholder="0.00"
              />
            </label>
            <label className="field">
              {daily ? '今日备量（份）' : '可售份数'}
              <input
                aria-label={daily ? '今日备量（份）· 可售份数' : '可售份数'}
                inputMode="numeric"
                value={stock}
                onChange={(e) => left(e.target.value)}
                placeholder="留空不限量"
              />
            </label>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={daily}
              onChange={(e) => {
                repeat(e.target.checked)
                left(
                  food?.stock == null
                    ? ''
                    : String(
                        e.target.checked
                          ? (food?.daily_limit ?? food.stock + (food.committed || 0))
                          : food.stock,
                      ),
                )
              }}
            />
            按每日备量限售
          </label>
          {daily && (
            <div className="quota-note">
              <div className="pills">
                {[10, 12, 20, 30].map((n) => (
                  <button
                    type="button"
                    className={stock === String(n) ? 'on' : ''}
                    key={n}
                    onClick={() => {
                      left(String(n))
                      off(false)
                    }}
                  >
                    {n} 份
                  </button>
                ))}
                <button type="button" onClick={() => left('')}>
                  不限量
                </button>
              </div>
              <p>
                {stock === ''
                  ? '留空不限量。'
                  : '今天已占用 ' +
                    (food?.committed || 0) +
                    ' 份，还可下单 ' +
                    Math.max(0, +stock - (food?.committed || 0)) +
                    ' 份。'}
                同道菜的大小份共用备量。每日零点按北京时间重置。
              </p>
            </div>
          )}
          {category_id <= 2 && +price > 1 && <small>小份减 1 元，大份加 2 元。</small>}
          <label className="check">
            <input type="checkbox" checked={sold_out} onChange={(e) => off(e.target.checked)} />
            标为售罄
          </label>
          {stock !== '' && +stock === 0 && (
            <p className="warn">库存为零时自动售罄。补充份数后可恢复。</p>
          )}
          <button className="primary full" disabled={busy || !valid || working} onClick={save}>
            {working ? '处理图片中…' : '保存到菜单'}
          </button>
          {food && (
            <button className="text full red" onClick={() => remove(true)}>
              <Trash2 />
              下架菜品
            </button>
          )}
        </>
      )}
      {err && <p className="warn">{err}</p>}
    </Sheet>
  )
}
export function Inventory() {
  const { menu, run, toast, busy } = useShop()
  const [food, choose] = useState<Dish | null | undefined>(),
    [q, find] = useState(''),
    [filter, pick] = useState(0)
  const items = menu.items.filter(
    (i) =>
      (!filter || filter === i.category_id || (filter === -1 && i.sold_out)) &&
      i.name.includes(q.trim()),
  )
  const toggle = (d: Dish) => {
    if (d.stock === 0) {
      choose(d)
      return
    }
    void run(async () => {
      await api('manage/menu', { id: d.id, version: d.version, sold_out: !d.manual })
      toast(d.name + (d.manual ? '已恢复供应' : '已售罄'))
    })
  }
  return (
    <div className="stack">
      <section className="surface">
        <div className="row between">
          <div className="search">
            <Search />
            <input placeholder="查找菜品" value={q} onChange={(e) => find(e.target.value)} />
          </div>
          <button className="primary" onClick={() => choose(null)}>
            <Plus />
            新增菜品
          </button>
        </div>
        <p>点「编辑」可设每日备量。下单即扣减，余量为零自动售罄。</p>
        <div className="tabs">
          {[{ id: 0, name: '全部' }, ...menu.categories, { id: -1, name: '已售罄' }].map((c) => (
            <button key={c.id} className={c.id === filter ? 'on' : ''} onClick={() => pick(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
        <small>更新后同步到顾客端，已提交的订单保留原价。</small>
      </section>
      <div className="stockgrid">
        {items.map((d) => (
          <article className="surface stockline" key={d.id}>
            <div className="row">
              <Picture d={d} />
              <div className="grow">
                <h3>{d.name}</h3>
                <p>{d.description}</p>
                <b className="price">{yuan(d.price_cents)}</b>　
                <small className="in">
                  {d.daily_limit != null
                    ? '今日备 ' +
                      d.daily_limit +
                      ' 份 · 已占用 ' +
                      d.committed +
                      ' · 剩 ' +
                      d.stock +
                      ' 份'
                    : d.stock === null
                      ? '不限量'
                      : '余 ' + d.stock + ' 份'}
                </small>
              </div>
            </div>
            <div className="row between">
              <button className="ghost" disabled={busy} onClick={() => toggle(d)}>
                {d.stock === 0 ? '补充库存' : d.sold_out ? '恢复供应' : '标为售罄'}
              </button>
              <button className="text" onClick={() => choose(d)}>
                <PenLine />
                编辑{d.name}
              </button>
            </div>
          </article>
        ))}
      </div>
      {!items.length && <Blank title="没有符合条件的菜品" />}
      {food !== undefined && <FoodForm food={food ?? undefined} close={() => choose(undefined)} />}
    </div>
  )
}
type Prep = ReturnType<typeof import('../../../shared/reports.js').forecast> & {
  weather: string
  factor: number
  days: number
  total: number
  fish: number
  bowls: number
  roe: number
  flour: number
  spawn: number
  day: string
  assumption: string
  weatherOptions: string[]
}
function Manual({ posted }: { posted: (day: string, ids: number[]) => void }) {
  const { run, busy, toast } = useShop()
  const [input, write] = useState(''),
    [lock, wait] = useState(false)
  const [bad, flag] = useState<string[]>([])
  const [session, newSession] = useState(0)
  const [proposal, offer] = useState<{
    text: string
    many: true
    confirm: RecordItem[]
    key: string
  } | null>(null)
  const [pending, progress] = useState(false)
  const seq = useRef(0)
  const set = (v: string) => {
    seq.current++
    write(v)
    offer(null)
    flag([])
    progress(false)
  }
  const preview = async (raw: string) => {
    const id = ++seq.current
    progress(true)
    try {
      const result = await api<{ line: string; row?: RecordItem }[]>('manage/segments', {
        text: raw,
      })
      if (id !== seq.current) return
      const lines = result.map((x) => x.line).join('\n')
      if (!result.length || lines.length > 600 || result.length > 20) {
        flag(['请分次输入，每次最多 20 笔、600 字。'])
        return
      }
      write(lines)
      const issues = result.flatMap((x, i) =>
        x.row ? [] : ['第 ' + (i + 1) + ' 行「' + x.line + '」请补全品名、数量或金额。'],
      )
      if (issues.length) {
        flag(issues)
        return
      }
      const rows = await api<RecordItem[]>('manage/ledger', { text: lines, many: true })
      if (id === seq.current) offer({ text: lines, many: true, confirm: rows, key: code() })
    } catch (e: any) {
      if (id === seq.current) flag([e.message || '识别失败，请保留原文重试。'])
    } finally {
      if (id === seq.current) progress(false)
    }
  }
  const hear = (s: string) => {
    set(s)
    void preview(s)
  }
  const confirm = () =>
    run(async () => {
      if (!proposal) return
      const result = await api<{ day: string; ids: number[] }>('manage/ledger', proposal)
      set('')
      newSession((n) => n + 1)
      posted(result.day, result.ids)
      toast('已记入今日日报 · ' + result.ids.length + ' 笔')
    })
  return (
    <section className="surface">
      <h2>语音记账</h2>
      <p>
        一次可说多笔，点结束后按笔分行。散单报菜名和份数，进货还要说金额。已收款的订单无需重复记。
      </p>
      <Voice key={session} book onText={hear} disabled={busy || pending} lock={wait} />
      <label className="field">
        识别文字，可修改
        <textarea
          className="book-input"
          aria-label="记账文字"
          rows={Math.max(3, Math.min(input.split('\n').length, 10))}
          maxLength={600}
          placeholder={'卖了三碗热干面\n进了五斤青菜十元'}
          value={input}
          disabled={lock || busy}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <div className="pills">
        {['卖了三碗热干面', '进了五斤青菜十元', '交电费八十元'].map((s) => (
          <button key={s} disabled={lock || busy} onClick={() => set(s)}>
            {s}
          </button>
        ))}
      </div>
      {bad.length > 0 && (
        <div className="bad-line" role="alert">
          <b>未入账，请改好后再识别</b>
          {bad.map((s) => (
            <div key={s}>{s}</div>
          ))}
        </div>
      )}
      {proposal ? (
        <div className="soft">
          <Draft rows={proposal.confirm} />
          <button className="primary full" onClick={confirm} disabled={busy || lock}>
            确认记入今天
          </button>
        </div>
      ) : (
        <button
          className="primary full"
          disabled={busy || lock || pending || !input.trim()}
          onClick={() => preview(input)}
        >
          {pending ? '正在按笔拆分…' : '识别品名和金额'}
        </button>
      )}
    </section>
  )
}
function csv(report: Report) {
  const escape = (x: unknown) => {
    let s = String(x ?? '')
    if (typeof x === 'string' && /^\s*[=+\-@]/.test(s)) s = "'" + s
    return '"' + s.replace(/"/g, '""') + '"'
  }
  const data = [
    ['日期', '明细', '数量', '单位', '金额（元）', '来源', '状态', '原因'],
    ...report.entries.map((e) => [
      e.day,
      e.goods,
      e.quantity,
      e.unit,
      e.amount_cents / 100,
      e.source,
      e.voided ? '作废' : '有效',
      e.why,
    ]),
  ]
    .map((r) => r.map(escape).join(','))
    .join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\ufeff' + data], { type: 'text/csv;charset=utf-8' }))
  a.download = '陶仙居流水-' + report.start + '至' + report.day + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}
function PrepAdvice({ weather }: { weather: string }) {
  const [pending, wait] = useState(false)
  const [response, show] = useState('')
  async function ask() {
    wait(true)
    try {
      const r = await api('talk', {
        shop: true,
        codex: true,
        text: '明天' + weather + '怎么分批备料，怎么减少浪费？',
      })
      show(
        r.method.startsWith('Codex 订阅')
          ? r.message.split('\n\n本机测算')[0]
          : 'Codex 暂未返回结果，请先按下方本机测算备料。',
      )
    } catch {
      show('暂时无法连接 Codex，仍可查看下方本机测算。')
    } finally {
      wait(false)
    }
  }
  return (
    <div>
      <button type="button" className="ghost" onClick={ask} disabled={pending}>
        {pending ? 'Codex 正在分析…' : response ? '重新分析备料' : '让 Codex 解读备料'}
      </button>
      <small>仅发送经营关键词和匿名汇总数字。录音、流水明细留在电脑。</small>
      {response && (
        <p className="recent-note" style={{ whiteSpace: 'pre-line' }}>
          {response}
        </p>
      )}
    </div>
  )
}
export function Books() {
  const { info, run, busy, toast } = useShop()
  const [date, setDate] = useState(info.today),
    [weekly, week] = useState(false),
    [monthly, month] = useState(false),
    [weather, setWeather] = useState(get<string>('weather', '晴')),
    [voidId, ask] = useState(0),
    [why, reason] = useState('')
  const r = useData<Report | null>('manage/dashboard?day=' + date, null)
  const report = useData<ReturnType<typeof import('../../../shared/reports.js').monthly> | null>(
    'manage/monthly?day=' + date,
    null,
  )
  const prep = useData<Prep | null>(
    'manage/prep?day=' + date + '&weather=' + encodeURIComponent(weather),
    null,
  )
  const [postedIds, markPosted] = useState<number[]>([])
  const dailyNotes =
    r?.entries.filter((e) => e.day === date && e.source === 'manual' && !e.voided) || []
  const recent = dailyNotes.filter((e) => postedIds.includes(e.id))
  const receipt = useRef<HTMLDivElement>(null)
  const shown = useRef(0)
  useEffect(() => {
    if (
      recent.length &&
      recent.length === postedIds.length &&
      shown.current !== postedIds[0] &&
      receipt.current
    ) {
      shown.current = postedIds[0]
      receipt.current.scrollIntoView({ block: 'center' })
    }
  }, [recent.length, postedIds])
  const entries = r?.entries.filter((e) => weekly || e.day === date) || []
  return (
    <div className="stack">
      <Manual
        posted={(day, ids) => {
          setDate(day || info.today)
          month(false)
          week(false)
          markPosted(ids)
        }}
      />
      {r && (
        <section className="surface">
          <div className="row between wrap">
            <div className="toggle">
              <button
                className={weekly || monthly ? '' : 'on'}
                onClick={() => {
                  month(false)
                  week(false)
                }}
              >
                日报
              </button>
              <button
                className={weekly ? 'on' : ''}
                onClick={() => {
                  month(false)
                  week(true)
                }}
              >
                周报
              </button>
              <button
                className={monthly ? 'on' : ''}
                onClick={() => {
                  month(true)
                  week(false)
                }}
              >
                月度周报
              </button>
            </div>
            <input
              aria-label="报表日期"
              className="short"
              type="date"
              min="2000-01-07"
              max={info.today}
              value={date}
              onChange={(e) => {
                if (
                  e.target.value &&
                  e.target.value <= info.today &&
                  e.target.value >= '2000-01-07'
                )
                  setDate(e.target.value)
              }}
            />
          </div>
          {info.trial && r.entries.some((e) => e.source === 'demo') && (
            <small>试用报表包含模拟流水，手记和订单收款将一并统计。</small>
          )}
          {monthly ? (
            report && (
              <Weeks
                report={report}
                select={(d: string) => {
                  setDate(d)
                  month(false)
                }}
              />
            )
          ) : (
            <>
              <p>
                {weekly ? r.start + ' 至 ' : ''}
                {r.day}　共 {(weekly ? r.week : r.daily).orders} 笔点单收款 · 出碗{' '}
                {(weekly ? r.week : r.daily).bowls} 碗
              </p>
              {!weekly && r.day === date && (
                <div ref={receipt} className="recent-note" aria-live="polite">
                  <b>
                    {recent.length
                      ? '刚记入日报 · ' + recent.length + ' 笔'
                      : '当日手记 · ' + dailyNotes.length + ' 笔'}
                  </b>
                  <p>
                    手记收入{' '}
                    {money(dailyNotes.reduce((n, e) => n + Math.max(e.amount_cents, 0), 0))} · 支出{' '}
                    {money(dailyNotes.reduce((n, e) => n + Math.max(-e.amount_cents, 0), 0))}
                    ，均已计入下方合计。
                  </p>
                  {(recent.length ? recent : dailyNotes.slice(0, 5)).map((e) => (
                    <div key={e.id} className="report-line">
                      <span>
                        {e.goods} × {e.quantity}
                        {e.unit}
                      </span>
                      <b>{money(e.amount_cents)}</b>
                    </div>
                  ))}
                  {!dailyNotes.length && <small>尚未手记。识别后请点「确认记入今天」。</small>}
                </div>
              )}
              <Metrics v={weekly ? r.week : r.daily} />
              <p className="small">收入扣除已录支出和退款。未登记的房租与人工等费用不包含在内。</p>
              <Bars r={r} />
              {weekly && (
                <div className="scrolltable">
                  <table>
                    <thead>
                      <tr>
                        {['日期', '收入', '支出', '退款', '净额'].map((x) => (
                          <th key={x}>{x}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {r.rows.map((x) => (
                        <tr key={x.day}>
                          <td>{x.day.slice(5)}</td>
                          {[x.income, x.cost, x.refund, x.net].map((v, i) => (
                            <td key={i}>{money(v)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      )}
      {prep && (
        <section className="surface">
          <div className="row between">
            <h2>{date === info.today ? '明日' : prep.day}备料</h2>
            <span className="badge">手选天气</span>
          </div>
          <div className="pills">
            {prep.weatherOptions.map((w) => (
              <button
                key={w}
                className={weather === w ? 'on' : ''}
                onClick={() => {
                  setWeather(w)
                  put('weather', w)
                }}
              >
                {w}
              </button>
            ))}
          </div>
          {prep.days ? (
            <>
              <div className="metrics">
                <div>
                  <small>面条用量 · {Number((prep.flour / 500).toFixed(2))} 斤</small>
                  <strong>{prep.flour} 克</strong>
                </div>
                <div>
                  <small>鱼籽面 · {prep.roe} 碗</small>
                  <strong>{prep.spawn} 克</strong>
                </div>
              </div>
              {date === info.today && prep.weather === weather && (
                <PrepAdvice key={prep.day + weather + prep.total + prep.today} weather={weather} />
              )}
              <Plan key={prep.day} plan={prep} />
            </>
          ) : (
            <p>当前日期前七天内暂无销售记录。先完成收款或记一笔散单。</p>
          )}
        </section>
      )}
      {r && (
        <section className="surface">
          <div className="row between">
            <h2>{monthly ? date + ' · ' : ''}账本流水</h2>
            {info.local && (
              <button className="ghost" onClick={() => csv(r)}>
                <Download />
                导出近 7 天
              </button>
            )}
          </div>
          {!entries.length && <p>本时段还没有记录。</p>}
          {entries.map((e) => (
            <div key={e.id} className={'split row between ' + (e.voided ? 'voided' : '')}>
              <div className="grow">
                <b>{e.goods}</b>
                <small>
                  {time(e.created_at, true)} ·{' '}
                  {e.source === 'demo'
                    ? '模拟'
                    : e.source === 'manual'
                      ? '手记'
                      : e.source === 'refund'
                        ? '线下退款'
                        : '订单收款'}
                  {e.voided ? ' · 已作废 ' + e.why : ''}
                </small>
              </div>
              <b>{money(e.amount_cents)}</b>
              {e.source === 'manual' && !e.voided && (
                <button
                  className="text"
                  onClick={() => {
                    reason('')
                    ask(e.id)
                  }}
                >
                  作废
                </button>
              )}
            </div>
          ))}
        </section>
      )}
      {voidId > 0 && (
        <Sheet title="作废这笔手记？" close={() => ask(0)}>
          <p>保留原始记录，从收支和备料建议中扣除。请说明原因。</p>
          <input
            aria-label="作废原因"
            placeholder="例如 录入重复"
            value={why}
            maxLength={60}
            onChange={(e) => reason(e.target.value)}
          />
          <button
            className="danger full"
            disabled={!why.trim() || busy}
            onClick={() =>
              run(async () => {
                await api('manage/void/' + voidId, { reason: why })
                ask(0)
                toast('已作废')
              })
            }
          >
            确认作废
          </button>
        </Sheet>
      )}
    </div>
  )
}

type Person = {
  passUntil: number | null
  issued: number
  id: number
  points: number
  consent: number
  visits: number
  spent: number
  reminded: number
  last_seen: number
}
type Members = {
  coupons: { issued: number; redeemed: number; savings: number }
  days: number
  list: Person[]
  total: number
  buyers: number
  repeat: number
  rate: number
  consented: number
}
export function Customers() {
  const [days, period] = useState(0)
  const r = useData<Members | null>('manage/members?days=' + days, null)
  const { run, busy, toast, info } = useShop()
  const [selected, select] = useState(0)
  const [choice, chooseOffer] = useState('return')
  const options: Record<string, { title: string; minimum: number; value: number }> = offers
  const [sample, demo] = useState(false)
  const [segment, group] = useState('全部会员')
  const visits = [0, 1, 1, 1, 1, 2, 2, 2, 3, 3, 4, 5]
  const buyers = visits.filter((n) => n > 0).length,
    repeat = visits.filter((n) => n > 1).length
  const [only, filter] = useState(false)
  if (!r) return <section className="surface">正在读会员记录…</section>
  return (
    <div className="stack">
      <section className="membercard">
        <div className="row between">
          <b>老顾客复购助手 · {r.days ? '近 ' + r.days + ' 天' : '累计'}复购率</b>
          <Users />
        </div>
        <h1>{r.rate}%</h1>
        <div>
          买过至少两次 {r.repeat} 人 ÷ 有消费的会员 {r.buyers} 人
        </div>
        <small>按会员卡去重，只计所选期间内已收款且未退款的订单。没有消费时为 0%。</small>
      </section>
      <section className="surface">
        <div className="tabs">
          {[0, 7, 30].map((d) => (
            <button key={d} className={days === d ? 'on' : ''} onClick={() => period(d)}>
              {d ? '近 ' + d + ' 天' : '累计'}
            </button>
          ))}
        </div>
        <div className="club-metrics">
          {(
            [
              ['未消费', r.total - r.buyers],
              ['仅一次', r.buyers - r.repeat],
              ['已复购', r.repeat],
            ] as const
          ).map(([k, n]) => (
            <button
              key={k}
              className={segment === k ? 'picked' : ''}
              onClick={() => group(segment === k ? '全部会员' : k)}
            >
              <strong>{n} 人</strong>
              {k}
            </button>
          ))}
        </div>
        <p>
          累计发券 {r.coupons.issued} 张 · 已核销 {r.coupons.redeemed} 张 · 用券减免{' '}
          {yuan(r.coupons.savings)}
        </p>
        {info.trial && (
          <>
            <button className="text" onClick={() => demo(!sample)}>
              {sample ? '收起模拟样例' : '查看模拟复购样例'}
            </button>
            {sample && (
              <div className="soft">
                <h3>模拟样例 · 不计入上方统计</h3>
                <p>12 位模拟会员的有效订单数</p>
                <div className="visit-bars">
                  {visits.map((n, i) => (
                    <div key={i}>
                      <b>{n}</b>
                      <i style={{ height: 4 + n * 11 }} />
                      <small>{i + 1}</small>
                    </div>
                  ))}
                </div>
                <p>
                  会员编号 01 至 12，柱高为订单数。{repeat} 位复购 ÷ {buyers} 位消费 ={' '}
                  <b>{Math.round((repeat * 1000) / buyers) / 10}%</b>。未消费的会员不计入分母。
                </p>
              </div>
            )}
          </>
        )}
      </section>
      <section className="surface">
        <h3>回访建议</h3>
        <p>
          有 {r.list.filter((x) => x.visits === 1 && x.consent && !x.issued).length}{' '}
          位只来过一次、同意提醒且可发券的会员。可选「仅一次」逐位发券。可选满 8 减 2、满 15 减 3
          或满 35 减 6，7 天有效。
        </p>
      </section>
      <section className="surface">
        <div className="row between wrap">
          <h2>会员 {r.total} 人</h2>
          {segment !== '全部会员' && (
            <button className="text" onClick={() => group('全部会员')}>
              {segment} ×
            </button>
          )}
          <button className="ghost" onClick={() => filter(!only)}>
            {only ? '查看全部' : '仅看同意提醒的 ' + r.consented + ' 人'}
          </button>
        </div>
        <p>只发站内提醒，每人 24 小时限一次。顾客可从会员卡一键退订。</p>
        {!r.total && <Blank title="等待街坊加入" hint="到顾客端领取会员卡，即可在这里看到记录。" />}
        {r.list
          .filter(
            (x) =>
              (!only || x.consent) &&
              (segment === '全部会员' ||
                (x.visits === 0 ? '未消费' : x.visits === 1 ? '仅一次' : '已复购') === segment),
          )
          .map((x) => (
            <div className="split row between wrap" key={x.id}>
              <div>
                <h3>
                  街坊 {String(x.id).padStart(6, '0')}{' '}
                  {x.passUntil && x.passUntil > now() && <span className="badge">常客月卡</span>}
                </h3>
                <small>
                  {x.visits} 次消费 · {yuan(x.spent)} · {x.points} 积分
                </small>
                {x.last_seen && <small>最近收款 {time(x.last_seen, true)}</small>}
              </div>
              {x.consent ? (
                <div className="row wrap">
                  <button
                    className="ghost"
                    disabled={busy || !!x.issued}
                    onClick={() => {
                      chooseOffer('return')
                      select(x.id)
                    }}
                  >
                    <Gift />
                    {x.issued ? '已发回访券' : '发回访券'}
                  </button>
                  <button
                    className="ghost"
                    disabled={busy || x.reminded > now() - 86400000}
                    onClick={() =>
                      run(async () => {
                        await api('manage/members/' + x.id + '/remind', {})
                        toast('已发送到这位会员的站内消息')
                      })
                    }
                  >
                    <Mail />
                    {x.reminded > now() - 86400000 ? '已提醒' : '站内提醒'}
                  </button>
                </div>
              ) : (
                <small>未同意提醒</small>
              )}
            </div>
          ))}
      </section>
      {!!selected && (
        <Sheet title="发放回访券" close={() => select(0)}>
          <h3>街坊 {String(selected).padStart(6, '0')}</h3>
          {visitOffers.map((k) => (
            <label className="check" key={k}>
              <input
                type="radio"
                name="offer"
                value={k}
                checked={choice === k}
                onChange={() => chooseOffer(k)}
              />
              {options[k].title} · 满 {options[k].minimum / 100} 减 {options[k].value / 100} 元
            </label>
          ))}
          <p>
            发放后 7
            天内有效。只放入会员卡，不发送短信。每人每天最多一张，有待用回访券时不可重复发放。
          </p>
          <button
            className="primary full"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api('manage/members/' + selected + '/coupon', { choice })
                select(0)
                toast(options[choice].title + '已放入会员卡')
              })
            }
          >
            确认发券
          </button>
        </Sheet>
      )}
    </div>
  )
}
type Review = {
  sample: number
  id: number
  order_id: number | null
  content: string
  stars: number
  customer_stars: number | null
  sent_at: number | null
  created_at: number
  reply: string
  manual: boolean
  options: { topic: string; label: string; reply: string }[]
}
import { ratingLabel as level, ratingGuide } from '../../../shared/rating.js'
function WriteReply({ r }: { r: Review }) {
  const { run, busy, toast, info } = useShop()
  const tag = 'draft-' + r.id
  const [text, setText] = useState(get(tag, r.options[0].reply)),
    [style, choose] = useState(0),
    [thinking, think] = useState(false)
  const [saved, keep] = useState(''),
    [count, used] = useState(0),
    [err, warn] = useState('')
  const write = (s: string) => {
    setText(s)
    put(tag, s)
    warn('')
  }
  const change = (stars: number) =>
    run(async () => {
      await api('manage/feedback/' + r.id + '/rate', { stars })
      if (r.options.some((v) => v.reply === text)) {
        put(tag, null)
        setText('')
        choose(0)
      }
    })
  useEffect(() => {
    if (!text && !get<string | null>(tag, null)) setText(r.options[0].reply)
  }, [r.stars])
  const rewrite = async (quick = true) => {
    if (thinking) return
    think(true)
    warn('')
    try {
      const result = await api('manage/feedback/' + r.id + '/rewrite', { stars: r.stars, quick })
      keep(text)
      write(result.reply)
      used((s) => s + 1)
      if (!quick && result.method !== 'Qwen3') toast('本机模型没有给出合适的内容，已使用门店措辞。')
    } catch (e: any) {
      warn(e.message)
    } finally {
      think(false)
    }
  }
  const send = () =>
    run(async () => {
      warn('')
      try {
        await api('manage/feedback/' + r.id + '/reply', {
          reply: text,
          stars: r.stars,
          confirm: true,
        })
        put(tag, null)
        toast(r.order_id ? '回复已发到顾客订单' : '已在本机保存回复，未外发')
      } catch (e: any) {
        warn(e.message)
      }
    })
  return (
    <article className="surface review">
      <div className="row between wrap">
        <div className="row">
          <b className={'badge ' + (r.stars < 3 ? 'bad' : r.stars === 5 ? 'good' : 'neutral')}>
            {level(r.stars)}
          </b>
          <small>{r.options[0].topic}</small>
        </div>
        <small>
          {r.order_id
            ? '店内订单 · 原评 ' + r.customer_stars + ' 星'
            : r.sample
              ? '模拟样例'
              : '导入文字'}{' '}
          · {time(r.created_at, true)}
        </small>
      </div>
      <h3>{r.content}</h3>
      <div className="row between wrap">
        <Stars value={r.stars} change={!r.sent_at && !thinking ? change : undefined} />
        <small>
          {r.stars} 星 · {r.sent_at ? '已回复' : r.manual ? '已调分类' : '回复分类'}
        </small>
      </div>
      {r.sent_at ? (
        <div className="soft">
          <p>{r.reply}</p>
          <small>
            {time(r.sent_at, true)} {r.order_id ? '顾客可见' : '只保存在本机'}
          </small>
        </div>
      ) : (
        <>
          <div className="row between wrap">
            <label htmlFor={'draft' + r.id}>
              <b>回复草稿</b>
            </label>
            <div className="row wrap">
              {saved && (
                <button
                  className="text"
                  onClick={() => {
                    write(saved)
                    keep('')
                  }}
                >
                  撤销改写
                </button>
              )}
              <button
                className="text"
                disabled={thinking}
                onClick={() => {
                  keep(text)
                  choose(1 - style)
                  write(r.options[1 - style].reply)
                }}
              >
                <RefreshCw />
                换个说法
              </button>
              {info.model.state !== 'missing' && (
                <>
                  <button className="text" disabled={thinking || busy} onClick={() => rewrite()}>
                    小陶改写
                  </button>
                  <button
                    className="text"
                    disabled={thinking || busy}
                    onClick={() => rewrite(false)}
                  >
                    {thinking ? '电脑正在写…' : '深度润色'}
                  </button>
                </>
              )}
            </div>
          </div>
          <textarea
            id={'draft' + r.id}
            maxLength={300}
            value={text}
            disabled={thinking}
            onChange={(e) => write(e.target.value)}
            placeholder="可直接修改回复内容"
          />
          {err && <p className="warn">{err}</p>}
          <div className="row between wrap">
            <small>
              {text.length}/300 · 本机留稿{count ? ' · 改写 ' + count + ' 次' : ''}
            </small>
            <button className="primary" disabled={!text.trim() || thinking || busy} onClick={send}>
              <Send />
              {r.order_id ? '发送回复' : '本机保存回复'}
            </button>
          </div>
        </>
      )}
    </article>
  )
}
type ExampleCheck = {
  total: number
  hits: number
  rate: number
  rows: { content: string; label: string; category: string; draft: string; stars: number }[]
}
function ReviewCheck({ close }: { close: () => void }) {
  const data = useData<ExampleCheck | null>('manage/review-check', null)
  const [category, show] = useState('全部')
  return (
    <Sheet title="模拟评价复核" close={close} wide>
      {data ? (
        <>
          <div className="soft">
            <h2>
              {data.hits} / {data.total} 分类相符 · {data.rate}%
            </h2>
            <p>使用原题自带模拟样本，要求达到 90%。只读复核，不计入真实评价，也不能发送。</p>
          </div>
          <div className="pills">
            {['全部', '好评', '中评', '差评', '不相符'].map((label) => (
              <button key={label} aria-pressed={label === category} onClick={() => show(label)}>
                {label}
              </button>
            ))}
          </div>
          {data.rows
            .filter(
              (x) =>
                category === '全部' ||
                (category === '不相符' ? x.category !== x.label : x.label === category),
            )
            .map((x, i) => (
              <div className="split" key={x.content + i}>
                <div className="row wrap">
                  <b>{x.content}</b>
                  <span className="badge">
                    预期 {x.label} · 识别 {x.category}
                  </span>
                  <Stars value={x.stars} />
                </div>
                <p>{x.draft}</p>
              </div>
            ))}
          {category === '不相符' && data.hits === data.total && <p>这组模拟评价全部匹配。</p>}
        </>
      ) : (
        <p>正在计算…</p>
      )}
    </Sheet>
  )
}
export function Feedback() {
  const [checking, inspect] = useState(false)
  const { run, busy, toast, info } = useShop()
  const items = useData<Review[]>('manage/feedback', [])
  const [tab, change] = useState(location.hash.endsWith('/low') ? '差评' : '全部'),
    [upload, show] = useState(false),
    [raw, lines] = useState(''),
    [limit, more] = useState(15)
  const rows = items
    .filter(
      (r) =>
        tab === '全部' ||
        (tab === '待回复' ? !r.sent_at : tab === '已回复' ? r.sent_at : level(r.stars) === tab),
    )
    .sort((a, b) => (tab === '差评' ? Number(!!a.sent_at) - Number(!!b.sent_at) : 0) || b.id - a.id)
  const input = raw
    .split(/\r?\n/)
    .map((t) => t.trim())
    .filter(Boolean)
  return (
    <div className="stack">
      <section className="surface">
        <div className="row between wrap">
          <h2>评价 {items.length} 条</h2>
          <button className="text" onClick={() => inspect(true)}>
            复核 50 条样例
          </button>
          {checking && <ReviewCheck close={() => inspect(false)} />}
          <button className="ghost" onClick={() => show(true)}>
            <Plus />
            导入评价
          </button>
        </div>
        <p>
          {info.trial && (
            <button
              className="ghost"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const r = await api('manage/feedback/samples', {})
                  toast('新增 ' + r.added + ' 条模拟样例，已导入的会跳过')
                })
              }
            >
              导入 50 条模拟样例
            </button>
          )}
          {ratingGuide}
          调整回复分类会保留顾客原评。点击“发送回复”即为店长确认。导入的外部评价只在本机保存。
        </p>
        <div className="tabs">
          {['全部', '待回复', '差评', '中评', '好评', '已回复'].map((k) => (
            <button
              key={k}
              className={k === tab ? 'on' : ''}
              onClick={() => {
                change(k)
                more(15)
              }}
            >
              {k}
            </button>
          ))}
        </div>
      </section>
      {items.some((r) => !r.sent_at && r.stars <= 2) && (
        <button
          className="track urgent"
          onClick={() => {
            change('差评')
            more(15)
          }}
        >
          有 {items.filter((r) => !r.sent_at && r.stars <= 2).length} 条差评等待回复
          <ChevronRight />
        </button>
      )}
      {!rows.length && <Blank title="这里还没有评价" hint="顾客完成取餐后可以在订单里打星。" />}
      {rows.slice(0, limit).map((r) => (
        <WriteReply key={r.id} r={r} />
      ))}
      {rows.length > limit && (
        <button className="ghost" onClick={() => more(limit + 15)}>
          再看 15 条
        </button>
      )}
      {upload && (
        <Sheet title="导入评价文字" close={() => show(false)}>
          <p>
            每行一条，每次至多 100 条。请先去掉个人信息。只处理本机文本，不登录、不代发到外卖平台。
          </p>
          <textarea
            aria-label="评价原文"
            value={raw}
            onChange={(e) => lines(e.target.value)}
            placeholder="在这里粘贴脱敏后的评价原文"
          />
          <button
            className="primary full"
            disabled={!input.length || input.length > 100 || busy}
            onClick={() =>
              run(async () => {
                await api('manage/feedback', { lines: input })
                lines('')
                change('全部')
                show(false)
                toast('已按内容生成星级分类和草稿')
              })
            }
          >
            导入 {input.length} 条
          </button>
        </Sheet>
      )}
    </div>
  )
}
