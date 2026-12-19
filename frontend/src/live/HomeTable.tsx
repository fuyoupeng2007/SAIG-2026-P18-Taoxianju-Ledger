import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { ScanLine, ChevronDown, ReceiptText } from 'lucide-react'
import { OrdersPage, isAndroid, startScan } from './Guest'
import { Sheet, api, stageLabel, status, tableNo, to, useShop, type Stage } from './state'
import './home-table.css'

type TableView = {
  table: string
  url: string | null
  active: { pickup: string; stage: Stage }[]
}

export function HomeTable({
  choose,
  zoom,
  setZoom,
}: {
  choose: () => void
  zoom: boolean
  setZoom: (v: boolean) => void
}) {
  const { info, seat, menu, changeSeat, orders, online, pending } = useShop()
  const number = seat.number
  const [view, setView] = useState<TableView | null>(null)
  const [failed, fail] = useState(false)
  const [expanded, expand] = useState(false)
  const valid = Number(number) > 0 && Number(number) <= menu.tables
  useEffect(() => {
    setView(null)
    fail(false)
    if (!info.local || !valid || !online) return
    let stale = false,
      fetching = false
    async function refresh() {
      if (document.hidden || fetching) return
      fetching = true
      try {
        const result = await api<TableView>('counter/table/' + number)
        if (!stale) {
          setView(result)
          fail(false)
        }
      } catch {
        if (!stale) {
          setView(null)
          fail(true)
        }
      } finally {
        fetching = false
      }
    }
    void refresh()
    const id = window.setInterval(refresh, 2500)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      stale = true
      clearInterval(id)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [number, info.local, info.phone, valid, online])
  const data = online && valid && view?.table === number ? view : null
  const own = orders.filter((o) => o.table_no === number)
  const active = data?.active ?? own.filter((o) => status(o.stage))
  const others = active.filter((a) => !own.some((o) => o.pickup === a.pickup))
  const first = active.find((a) => a.stage === 'ready') || active[0]
  const label = valid ? number + ' 桌' : '请选择桌号'
  const options = Array.from({ length: menu.tables }, (_, i) => tableNo(i + 1))
  const switcher = (
    <div className="desk-switch">
      {options.slice(0, 4).map((n) => (
        <button
          key={n}
          aria-label={'切到' + n + '桌'}
          aria-pressed={n === number}
          onClick={() => changeSeat(n)}
        >
          {n}
        </button>
      ))}
      {options.length > 4 &&
        (zoom ? (
          <select
            aria-label="选择其他桌号"
            value={number}
            onChange={(e) => changeSeat(e.target.value)}
          >
            {options.map((n) => (
              <option value={n} key={n}>
                {n} 桌
              </option>
            ))}
          </select>
        ) : (
          <button onClick={choose}>
            更多桌
            <ChevronDown />
          </button>
        ))}
    </div>
  )
  function code(large: boolean) {
    if (!valid)
      return (
        <button
          onClick={() => {
            setZoom(false)
            choose()
          }}
        >
          选择桌号
        </button>
      )
    if (!online || failed) return <span role="status">暂时无法连接，正在重试</span>
    if (!data) return <span role="status">正在获取桌码…</span>
    if (!data.url)
      return (
        <button
          className="desk-disabled"
          onClick={() => {
            setZoom(false)
            to('scan')
          }}
        >
          手机连接已关闭
          <br />
          去开启连接
        </button>
      )
    const qr = (
      <QRCodeSVG
        role="img"
        title={label + '微信点餐码'}
        value={data.url}
        size={large ? 328 : 164}
        minVersion={4}
        marginSize={4}
        level="M"
      />
    )
    return large ? (
      qr
    ) : (
      <button
        className="desk-code"
        onClick={() => setZoom(true)}
        aria-label={'放大' + number + '桌点餐码'}
      >
        {qr}
      </button>
    )
  }
  return (
    <>
      <section className="home-table" aria-label="选桌与本桌订单">
        {info.local ? (
          <div className="desk-grid">
            <div className="desk-left">
              <div className="desk-title">
                <strong>{label}</strong>
                <button onClick={() => setZoom(true)}>放大桌码</button>
              </div>
              {switcher}
              <small>
                {pending
                  ? '有订单待核对，请先查看餐篮。'
                  : data?.url
                    ? '微信扫一扫，直接进入这桌的菜单。'
                    : '切换桌号后，已下单的餐品仍在原桌。'}
              </small>
            </div>
            <div className="desk-qr">{code(false)}</div>
          </div>
        ) : (
          <div className="desk-phone">
            <strong>{valid ? label : '还未绑定桌号'}</strong>
            <button onClick={isAndroid() ? startScan : choose}>
              <ScanLine />
              {valid ? '扫码换桌' : '扫码选桌'}
            </button>
          </div>
        )}
        <button className="desk-orders" aria-expanded={expanded} onClick={() => expand(!expanded)}>
          <ReceiptText />
          <b>本桌订单</b>
          <span aria-live="polite">
            {first
              ? first.pickup +
                ' · ' +
                stageLabel[first.stage] +
                (active.length > 1 ? ' · 共' + active.length + '单' : '')
              : own.length
                ? '本机 ' + own.length + ' 单'
                : info.local && !data
                  ? '查看进度'
                  : '暂无订单'}
          </span>
          <ChevronDown />
        </button>
        {expanded && (
          <div className="desk-details" key={number}>
            {others.length > 0 && (
              <>
                <small>本桌其他设备 · 取餐进度</small>
                {others.map((a) => (
                  <div className="desk-pickup" key={a.pickup}>
                    <b>{a.pickup}</b>
                    <span className={'badge ' + a.stage}>{stageLabel[a.stage]}</span>
                  </div>
                ))}
              </>
            )}
            {own.length > 0 ? (
              <>
                <small>本机在 {label} 的订单</small>
                <OrdersPage tableOnly />
              </>
            ) : (
              !others.length && (
                <p>
                  {valid
                    ? '本机在 ' + label + ' 还没有订单。下单后可在这里查看取餐号和进度。'
                    : '请先扫桌码，再点餐。'}
                </p>
              )
            )}
          </div>
        )}
      </section>
      {info.local && zoom && (
        <Sheet title={'微信扫码点餐 · ' + label} close={() => setZoom(false)}>
          <div className="desk-zoom">
            {switcher}
            {code(true)}
            <strong>{label}</strong>
            {data?.url && <p>连同一热点，用微信扫一扫。打开后请核对桌号。</p>}
          </div>
        </Sheet>
      )}
    </>
  )
}
