import { useState, useEffect } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  Pencil,
  Plus,
  Trash2,
  BookOpen,
  QrCode,
  ReceiptText,
} from 'lucide-react'
import { complianceGuard } from '../../shared/compliance.js'
import { yuan, stages } from '../../shared/menu.js'
import { useShop, api, time, modeName, type Dish } from './store'
import { Brand, Sheet } from './ui'
const empty = {
  name: '',
  description: '',
  price_cents: 0,
  category_id: 1,
  id: 0,
  version: 0,
  sold_out: false,
}
function Codes() {
  const [urls, set] = useState<string[]>([]),
    [url, select] = useState(''),
    [table, change] = useState('03')
  useEffect(() => {
    api<{ local: string; lan: string[] }>('shop/network-info')
      .then((x) => {
        set([x.local, ...x.lan])
        select(x.lan[0] || x.local)
      })
      .catch(() => {
        set([location.origin])
        select(location.origin)
      })
  }, [])
  const link = url + '/order?table=' + table
  return (
    <div className="panel codes">
      <h2>扫码点单桌牌</h2>
      <label>
        访问地址
        <select value={url} onChange={(e) => select(e.target.value)}>
          {urls.map((u, i) => (
            <option key={u} value={u}>
              {i ? '桌码' : '演示店铺'} · {u}
            </option>
          ))}
        </select>
      </label>
      <label>
        桌号
        <input
          value={table}
          onChange={(e) =>
            change(e.target.value.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 8))
          }
        />
      </label>
      {table && url && (
        <div className="paper">
          <h2>陶仙居 · {table} 号桌</h2>
          <QRCodeSVG value={link} size={212} marginSize={4} />
          <a href={link} target="_blank" rel="noreferrer">
            {link}
          </a>
        </div>
      )}
      <p>
        {url === urls[0]
          ? '扫码加入同一演示店铺。仅供模拟点单，勿输入个人信息。'
          : '请让手机连接同一桌码并选择对应网卡。'}
      </p>
      <button
        className="primary"
        disabled={!table || !url}
        onClick={() => window.print()}
      >
        打印桌牌
      </button>
    </div>
  )
}
function cents(text: string) {
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(text)) return 0
  const [w, f = ''] = text.split('.')
  return Number(w) * 100 + Number(f.padEnd(2, '0'))
}
export default function Admin() {
  const { menu, orders, online } = useShop('admin')
  const [tab, show] = useState(0),
    [draft, edit] = useState<Dish>(),
    [price, setPrice] = useState(''),
    [error, report] = useState('')
  const [filter, find] = useState('')
  const [imageData, picture] = useState<string | null>()
  const [authorized, consent] = useState(false),
    [ai, mark] = useState(false)
  const [loading, busy] = useState(false)
  async function choose(file?: File) {
    if (!file) return
    picture(undefined)
    consent(false)
    mark(false)
    report('')
    if (
      !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
      file.size > 2097152
    ) {
      report('请使用 2 MB 以内的 PNG、JPG 或 WebP 图片。')
      return
    }
    busy(true)
    try {
      const data = await new Promise<string>((done, fail) => {
        const r = new FileReader()
        r.onload = () => done(String(r.result))
        r.onerror = fail
        r.readAsDataURL(file)
      })
      const img = new Image()
      img.src = data
      await img.decode()
      if (img.naturalHeight * img.naturalWidth > 24000000) throw Error()
      picture(data)
    } catch {
      report('图片无法读取或超过 2400 万像素。')
    } finally {
      busy(false)
    }
  }
  function begin(d: Dish) {
    picture(undefined)
    consent(false)
    mark(false)
    edit(d)
    report('')
    setPrice(d.id ? yuan(d.price_cents).slice(1) : '')
  }
  async function save(d: Dish, method: string, data?: object) {
    try {
      await api('admin/menu' + (d.id ? '/' + d.id : ''), method, data)
      edit(undefined)
      report('')
    } catch (e: any) {
      report(
        e.code === 'DUPLICATE_NAME'
          ? '菜名已存在'
          : e.code === 'COMPLIANCE_BLOCKED'
            ? '存在违规宣传用语，请修改。'
            : '操作未完成，请刷新后核对。',
      )
    }
  }
  const ok = draft && complianceGuard(draft.name, draft.description)
  const active = orders.filter((o) => o.status !== 'completed').length
  return (
    <main className="workspace admin">
      <header className="row">
        <Brand online={online} />
        <b>掌柜台</b>
      </header>
      <section className="summary">
        <div>
          <small>在售菜品</small>
          <strong>
            {menu.items.filter((i) => !i.sold_out).length}
            <small> / {menu.items.length}</small>
          </strong>
        </div>
        <div>
          <small>待出餐</small>
          <strong>{active}</strong>
        </div>
        <div>
          <small>累计订单额</small>
          <strong>{yuan(orders.reduce((a, b) => a + b.total_cents, 0))}</strong>
        </div>
      </section>
      <nav className="tabs">
        {['菜单管理', '桌码', '订单'].map((t, i) => (
          <button key={t} aria-pressed={tab === i} onClick={() => show(i)}>
            {
              [
                <BookOpen key="a" />,
                <QrCode key="b" />,
                <ReceiptText key="c" />,
              ][i]
            }
            {t}
          </button>
        ))}
      </nav>
      {error && !draft && <p role="alert">{error}</p>}
      {tab === 0 && (
        <>
          <div className="row tools">
            <input
              placeholder="搜索菜名"
              aria-label="搜索菜名"
              value={filter}
              onChange={(e) => find(e.target.value)}
            />
            <button className="primary" onClick={() => begin(empty)}>
              <Plus />
              新增菜品
            </button>
          </div>
          <div className="panel inventory">
            {menu.items
              .filter((d) => d.name.includes(filter))
              .map((d) => (
                <div className="row stock" key={d.id}>
                  <div className="grow">
                    <h4>{d.name}</h4>
                    <small>
                      {
                        menu.categories.find((x) => x.id === d.category_id)
                          ?.name
                      }{' '}
                      · {d.sold_out ? '已售罄' : '在售'}
                    </small>
                  </div>
                  <button
                    className="link"
                    aria-label={'改价' + d.name}
                    onClick={() => begin(d)}
                  >
                    {yuan(d.price_cents)}
                    <Pencil />
                  </button>
                  <button
                    disabled={!online}
                    aria-label={(d.sold_out ? '上架' : '售罄') + d.name}
                    className={d.sold_out ? 'green' : ''}
                    onClick={() =>
                      save(d, 'PATCH', {
                        version: d.version,
                        sold_out: !d.sold_out,
                      })
                    }
                  >
                    {d.sold_out ? '上架' : '售罄'}
                  </button>
                </div>
              ))}
          </div>
        </>
      )}
      {tab === 1 && <Codes />}
      {tab === 2 &&
        (orders.length ? (
          orders.map((o) => (
            <article className="panel mb-3" key={o.id}>
              <h3>
                #{o.id} · {o.table_no} 桌 · {modeName(o)} · {stages[o.status]}
              </h3>
              <p>
                {o.items
                  .map((l) => l.name + ' ' + l.spec + ' ×' + l.quantity)
                  .join('，')}
              </p>
              <div className="row">
                <small>{time(o)}</small>
                <b>{yuan(o.total_cents)}</b>
              </div>
            </article>
          ))
        ) : (
          <p>还没有订单</p>
        ))}
      {draft && (
        <Sheet
          title={draft.id ? '编辑菜品' : '新增菜品'}
          close={() => {
            edit(undefined)
            report('')
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (ok && cents(price) && !loading && (!imageData || authorized))
                save(draft, draft.id ? 'PATCH' : 'POST', {
                  ...draft,
                  imageData,
                  authorized,
                  ai,
                  version: draft.version || undefined,
                  price_cents: cents(price),
                })
            }}
          >
            <label>
              售价（元）
              <input
                autoFocus
                inputMode="decimal"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </label>
            <label>
              菜名
              <input
                required
                maxLength={32}
                value={draft.name}
                onChange={(e) => edit({ ...draft, name: e.target.value })}
              />
            </label>
            <label>
              分类
              <select
                value={draft.category_id}
                onChange={(e) =>
                  edit({ ...draft, category_id: Number(e.target.value) })
                }
              >
                {menu.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              菜品介绍
              <input
                maxLength={100}
                value={draft.description}
                onChange={(e) =>
                  edit({ ...draft, description: e.target.value })
                }
              />
            </label>
            <label>
              插入菜品图片
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => choose(e.currentTarget.files?.[0])}
              />
            </label>
            <small>
              仅用自有或获授权的图片。单张 ≤ 2
              MB，勿含人物、定位或私人信息。保存后点单页同步显示。
            </small>
            {(imageData ||
              (imageData === undefined && draft.photo != null)) && (
              <div className="row my-2">
                <img
                  alt="菜图预览"
                  className="h-24 w-32 object-contain"
                  src={
                    imageData ||
                    '/api/dish-image/' + draft.id + '?v=' + draft.version
                  }
                />
                <button type="button" onClick={() => picture(null)}>
                  恢复插画
                </button>
              </div>
            )}
            {imageData && (
              <>
                <label>
                  <input
                    className="!inline !min-h-0 !w-4"
                    type="checkbox"
                    checked={authorized}
                    onChange={(e) => consent(e.target.checked)}
                  />{' '}
                  已确认图片授权
                </label>
                <label>
                  <input
                    className="!inline !min-h-0 !w-4"
                    type="checkbox"
                    checked={ai}
                    onChange={(e) => mark(e.target.checked)}
                  />{' '}
                  AI 生成图片，显示角标
                </label>
              </>
            )}
            {!ok && <p role="alert">存在违规宣传用语，请修改后保存。</p>}
            {price && !cents(price) && (
              <p role="alert">请填写 0.01 至 9999.99 元</p>
            )}
            {error && <p>{error}</p>}
            <div className="row mt-4">
              {!!draft.id && (
                <button
                  type="button"
                  onClick={() => {
                    if (confirm('确认移除此菜品？')) save(draft, 'DELETE')
                  }}
                >
                  <Trash2 />
                  删除
                </button>
              )}
              <button
                className="primary grow"
                disabled={
                  loading ||
                  (!!imageData && !authorized) ||
                  !ok ||
                  !cents(price) ||
                  !draft.name.trim() ||
                  !online
                }
              >
                保存菜品
              </button>
            </div>
          </form>
        </Sheet>
      )}
    </main>
  )
}
