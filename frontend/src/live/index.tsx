import { useEffect, useState } from 'react'
import { HomeTable } from './HomeTable'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChefHat,
  ClipboardList,
  Download,
  Ellipsis,
  FileCheck2,
  Gift,
  History,
  House,
  LogOut,
  Menu as Lines,
  MessageCircleHeart,
  NotebookTabs,
  PanelLeftClose,
  QrCode,
  ReceiptText,
  ScanLine,
  Settings2,
  ShoppingBag,
  Sparkles,
  Store,
  Utensils,
  Users,
  X,
} from 'lucide-react'
import {
  api,
  Blank,
  count,
  get,
  initial,
  Provider,
  put,
  route,
  Sheet,
  status,
  to,
  useShop,
  working,
} from './state'
import {
  MenuPage,
  TableChooser,
  CartPage,
  OrdersPage,
  ClubPage,
  MiniCart,
  startScan,
  isAndroid,
} from './Guest'
import { Talk } from './Talk'
import { Owner, SignIn } from './Owner'
import { Art } from './Art'
import { Downloads } from './Device'
import './live.css'
import './cooking.css'
import './loyalty.css'
const guestNav = [
  ['menu', '点餐', Utensils],
  ['tao', '问小陶', Sparkles],
  ['orders', '订单', ReceiptText],
  ['club', '会员卡', Gift],
] as const
const staffNav = [
  ['owner', '店铺总览', House],
  ['helper', '问小陶', Sparkles],
  ['queue', '接单后厨', ChefHat],
  ['stock', '菜单库存', Utensils],
  ['books', '账本备料', NotebookTabs],
  ['feedback', '顾客评价', MessageCircleHeart],
  ['members', '街坊会员', Users],
  ['works', '门店图文', FileCheck2],
  ['manage', '门店设置', Settings2],
  ['scan', '微信扫码点餐', ScanLine],
  ['install', '连接手机', QrCode],
  ['proof', '现场复核', FileCheck2],
  ['audit', '操作记录', History],
] as const
const navTitle: Record<string, string> = {
  download: '下载软件与扫码',
  cart: '核对餐篮',
  ...Object.fromEntries([...guestNav, ...staffNav].map(([k, v]) => [k, v])),
}
function useMedia(query: string) {
  const [yes, match] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const mq = matchMedia(query)
    const update = () => match(mq.matches)
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [query])
  return yes
}
function App() {
  const {
    info,
    page,
    menu,
    online,
    seat,
    orders,
    cart,
    staff,
    owner,
    large,
    setLarge,
    setAskText,
    run,
    toast,
  } = useShop()
  const [identity, identify] = useState(false)
  const [showCode, zoomCode] = useState(false)
  const openCode = () => {
    drawer(false)
    to('menu')
    zoomCode(true)
  }
  useEffect(() => {
    if (page !== 'menu') zoomCode(false)
  }, [page])
  const [table, pick] = useState(false),
    [more, drawer] = useState(false)
  const desktop = useMedia('(min-width: 1080px)')
  const customerActive = orders.filter((o) => status(o.stage)),
    waiting = staff.filter((o) => o.stage === 'pending').length
  const capable = info.role === 'owner' || (info.role === 'kitchen' && page === 'queue')
  const [read, markRead] = useState(() => get('read-low-review', 0, true))
  const attention = info.attention
  useEffect(() => {
    if (page === 'feedback' && attention?.id && attention.id > read) {
      markRead(attention.id)
      put('read-low-review', attention.id, true)
    }
  }, [page, attention, read])
  const requests = staff.filter((o) => o.help && !o.help.handled).length
  const links = owner
    ? staffNav.filter(([k]) =>
        info.role === 'kitchen'
          ? k === 'queue'
          : info.local || !['scan', 'install', 'proof'].includes(k),
      )
    : guestNav
  const go = (key: string) => {
    drawer(false)
    to(key)
  }
  const exit = () =>
    run(async () => {
      await api('logout', {})
      put('talk-owner', null, true)
      go('menu')
      toast('已退出店员权限，进入顾客点餐')
    })
  const nav = (compact = false) => (
    <>
      {links
        .filter(([k]) => !compact || !owner || ['owner', 'queue', 'books', 'feedback'].includes(k))
        .map(([key, label, Icon]) => {
          const name =
            compact && key === 'owner' ? '总览' : compact && key === 'feedback' ? '评价助手' : label
          const number =
            key === 'queue'
              ? waiting
              : key === 'orders'
                ? customerActive.length
                : key === 'feedback'
                  ? attention?.count || 0
                  : 0
          return (
            <button
              key={key}
              aria-label={name}
              className={'navitem ' + (key === page ? 'active' : '')}
              onClick={() => go(key)}
              aria-current={key === page ? 'page' : undefined}
            >
              <Icon />
              <span>{name}</span>
              {number > 0 && <b>{number}</b>}
            </button>
          )
        })}
      {compact && owner && (
        <button className="navitem" onClick={() => drawer(true)}>
          <Ellipsis />
          <span>更多</span>
        </button>
      )}
    </>
  )
  const brand = (
    <button
      className="brand"
      onClick={() => go(owner && capable ? (info.role === 'kitchen' ? 'queue' : 'owner') : 'menu')}
    >
      <img src="/food/tao.png" alt="" />
      <span>{menu.name}</span>
    </button>
  )
  const extra = (
    <>
      {!owner && info.local && (
        <button className="navitem sx-entry" onClick={() => go('works')}>
          <FileCheck2 />
          #20 海报图文
        </button>
      )}
      {!owner && (
        <button className="navitem" onClick={() => go(info.role === 'kitchen' ? 'queue' : 'owner')}>
          <Store />
          {info.role === 'kitchen'
            ? '后厨工作台'
            : info.role === 'owner'
              ? '店长工作台'
              : '店长登录'}
        </button>
      )}
      {isAndroid() && (
        <button className="navitem" onClick={startScan}>
          <ScanLine />
          扫码连接
        </button>
      )}
      {!owner && info.local && (
        <button className="navitem" onClick={openCode}>
          <ScanLine />
          微信扫码点餐
        </button>
      )}
      {!owner && info.local && (
        <button className="navitem" onClick={() => go('download')}>
          <Download />
          下载软件与扫码
        </button>
      )}
      {!owner && info.local && (
        <button className="navitem" onClick={() => go('proof')}>
          <FileCheck2 />
          现场复核
        </button>
      )}
      {owner && (
        <button className="navitem" onClick={capable ? exit : () => go('menu')}>
          <Utensils />
          切到顾客端
        </button>
      )}
      {info.role !== 'guest' && (
        <button className="navitem" onClick={exit}>
          <LogOut />
          退出店员端
        </button>
      )}
    </>
  )
  const ask = (s?: string) => {
    if (s) setAskText(s)
    go('tao')
  }
  const chat = ['tao', 'helper'].includes(page)
  const aside =
    desktop && !chat && (!owner || (capable && page === 'owner' && info.role === 'owner'))
  const body = owner ? (
    capable ? (
      <Owner />
    ) : (
      <SignIn />
    )
  ) : page === 'download' && info.local ? (
    <div className="stack">
      <section className="surface">
        <h2>手机和电脑用同一家店</h2>
        <p>
          语音在本店电脑识别。店长启用 Codex
          时，仅发送经营关键词和匿名汇总数字。默认仅这台电脑可用。需要手机时，在连接页开启局域网，再用同一可信
          Wi-Fi 扫码。
        </p>
        <button className="primary full" onClick={openCode}>
          <ScanLine />
          微信扫码点餐 · 免安装
        </button>
        <button className="ghost full" onClick={() => go('install')}>
          <QrCode />
          管理点餐码与安装码
        </button>
      </section>
      <Downloads />
    </div>
  ) : page === 'cart' ? (
    <CartPage />
  ) : page === 'orders' ? (
    <OrdersPage />
  ) : page === 'club' ? (
    <ClubPage />
  ) : page === 'tao' ? (
    <Talk />
  ) : (
    <MenuPage ask={ask} />
  )
  useEffect(() => {
    document.title = (navTitle[page] || '点餐') + ' · ' + menu.name
  }, [page, menu.name])
  if (page === 'works' && (info.local || info.role === 'owner')) return <Art />
  return (
    <div
      className={
        'shell ' +
        (owner ? 'staff-shell' : 'guest-shell') +
        (aside ? ' with-aside' : '') +
        (chat ? ' is-chat' : '')
      }
    >
      <aside className="rail">
        {brand}
        <div className="caption">{owner ? '店员工作台' : '来吃碗面'}</div>
        <nav>{nav()}</nav>
        {!owner && (
          <button
            className={'navitem ' + (page === 'cart' ? 'active' : '')}
            onClick={() => go('cart')}
          >
            <ShoppingBag />
            餐篮 {count(cart) > 0 && <b>{count(cart)}</b>}
          </button>
        )}
        <div className="railbottom">
          {extra}
          <div className="railnote">
            <i className={'light ' + (!online ? 'off' : '')} />
            {info.trial ? '试用账本' : '正式营业'} · 本机服务
          </div>
        </div>
      </aside>
      <div className="bodycol">
        <header className="topbar">
          <div className="row grow">
            {page === 'cart' ? (
              <button className="round" onClick={() => go('menu')} aria-label="返回点餐">
                <ArrowLeft />
              </button>
            ) : null}
            {page === 'menu' ? (
              <>
                {brand}
                <h2>堂食与打包</h2>
              </>
            ) : (
              <h2>{navTitle[page] || menu.name}</h2>
            )}
            {info.trial && <span className="testtag">试用</span>}
          </div>
          {!owner && (
            <button className="seat" onClick={() => pick(true)}>
              {seat.number ? seat.number + ' 桌' : '扫桌码'}
              <ChevronDown />
            </button>
          )}
          {owner && capable && info.role === 'owner' && (
            <button className="seat" onClick={() => go('queue')}>
              <ChefHat />
              {waiting} 待接
            </button>
          )}
          <button aria-pressed={large} className="fontbtn" onClick={() => setLarge(!large)}>
            {large ? '标准字' : '大字'}
          </button>
          <button aria-label="更多功能" className="round drawerbtn" onClick={() => drawer(true)}>
            <Lines />
          </button>
        </header>
        <main className={'view ' + page}>
          {page === 'menu' && (
            <div className="identity">
              <button
                onClick={() => (info.role === 'guest' ? identify(true) : exit)}
                className="as-guest"
              >
                <Utensils />
                <span>{info.role === 'guest' ? '顾客登录' : '切换为顾客'}</span>
              </button>
              {info.local && (
                <button className="wechat-entry" aria-label="打开微信点餐码" onClick={openCode}>
                  <QrCode />
                  <span>微信扫码点餐</span>
                </button>
              )}
              <button
                onClick={() => go(info.role === 'kitchen' ? 'queue' : 'owner')}
                className="as-owner"
              >
                <Store />
                <span>
                  {info.role === 'guest'
                    ? '店长登录'
                    : info.role === 'owner'
                      ? '店长工作台'
                      : '后厨工作台'}
                </span>
                <ChevronDown />
              </button>
            </div>
          )}
          {info.local && !owner && (page === 'club' || page === 'menu') && !desktop && (
            <button className="sx-entry launch20" onClick={() => go('works')}>
              <FileCheck2 />
              #20 海报图文
              <ArrowRight />
            </button>
          )}
          {owner && page === 'owner' && capable && (
            <div className="owner-tools">
              <button onClick={() => go('stock')}>
                <Utensils />
                改菜调价
              </button>
              <button onClick={() => go('feedback')}>
                <MessageCircleHeart />
                评价助手
              </button>
              <button onClick={exit}>
                <LogOut />
                切换为顾客
              </button>
            </div>
          )}
          {identity && (
            <Sheet title="顾客登录" close={() => identify(false)}>
              <p>
                你已获得这台设备的顾客身份，点单无需手机号。下单后在首页点“本桌订单”查看进度、评价和店长回复。
              </p>
              <div className="soft">
                <h3>{seat.number ? seat.number + ' 桌' : '请扫本桌点餐码'}</h3>
                <small>换桌时请重新扫码，会员卡和历史订单会保留在本设备。</small>
              </div>
              <button
                className="primary full"
                onClick={() => {
                  identify(false)
                  if (!seat.number) pick(true)
                }}
              >
                {seat.number ? '进入点餐' : '绑定餐桌'}
              </button>
              <button
                className="text full"
                onClick={() => {
                  identify(false)
                  go('club')
                }}
              >
                查看会员卡
              </button>
            </Sheet>
          )}
          {owner && requests > 0 && page !== 'queue' && !chat && (
            <button className="track urgent" onClick={() => to('queue')}>
              <ChefHat />有 {requests} 个桌边呼叫
              <ArrowRight />
            </button>
          )}
          {owner &&
            info.role === 'owner' &&
            attention &&
            attention.id > read &&
            page !== 'feedback' && (
              <button className="track urgent" onClick={() => to('feedback/low')}>
                <MessageCircleHeart />有 {attention.count} 条差评等待回复
                <ArrowRight />
              </button>
            )}
          {!owner && page === 'menu' && (
            <HomeTable choose={() => pick(true)} zoom={showCode} setZoom={zoomCode} />
          )}
          {body}
        </main>
      </div>
      {aside && (
        <div className="assistcol">
          <Talk key={owner ? 'shop' : 'customer'} side shop={owner} />
        </div>
      )}
      {!desktop && !owner && page !== 'cart' && !chat && <MiniCart />}
      <nav className="bottombar">{nav(true)}</nav>
      {table && <TableChooser close={() => pick(false)} />}
      {more && (
        <Sheet title={owner ? '店员工具' : '更多功能'} close={() => drawer(false)}>
          <div className="drawer">
            {owner && capable && nav()}
            {extra}
          </div>
          <p className="small">
            陶仙居 {info.version} · {info.trial ? '试用与店铺账本分开' : '营业账本'} ·{' '}
            {online ? '本机在线' : '已断线'}
          </p>
        </Sheet>
      )}
    </div>
  )
}
const root = createRoot(document.getElementById('root')!)
async function mount() {
  try {
    const first = await initial()
    root.render(
      <Provider initial={first}>
        <App />
      </Provider>,
    )
  } catch (e: any) {
    root.render(
      <div className="boot">
        <img src="/food/tao.png" alt="" />
        <h2>{e.message || '暂时无法连接门店'}</h2>
        <button className="primary" onClick={mount}>
          重新连接
        </button>
        {isAndroid() && (
          <button className="ghost" onClick={startScan}>
            重新扫码
          </button>
        )}
      </div>,
    )
  }
}
void mount()
