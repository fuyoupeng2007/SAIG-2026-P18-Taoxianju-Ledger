import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  ArrowRight,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  FileDown,
  FolderOpen,
  History,
  LockKeyhole,
  Pause,
  Play,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Store,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import { api, Blank, get, now, put, Sheet, tableNo, time, to, useData, useShop } from './state'
import criteria from '../criteria.json'
import studioDocs from './studio-docs.json'
type PC = {
  waitingRedmi?: boolean
  ips: { ip: string; name: string }[]
  address: string | null
  setup: boolean
  active: number
  paired: number
}
function Account() {
  const { info, run, toast, busy } = useShop()
  const [oldPin, old] = useState(''),
    [pin, change] = useState(''),
    [repeat, again] = useState('')
  return (
    <form
      className="surface"
      onSubmit={(e) => {
        e.preventDefault()
        if (pin !== repeat) {
          toast('两次新密码不一致')
          return
        }
        void run(async () => {
          await api('manage/password', { oldPin, pin })
          old('')
          change('')
          again('')
          toast('密码已修改，其他设备需重新登录')
        })
      }}
    >
      <h2>店长 {info.ownerName} · 修改密码</h2>
      <p>
        {info.initialPin ? '当前使用初始密码，请尽快修改。' : ''}
        仅在可信的个人热点或本机修改。新密码至少 8 位，请勿使用重复数字。
      </p>
      <label className="field">
        原密码
        <input
          type="password"
          autoComplete="current-password"
          value={oldPin}
          maxLength={80}
          onChange={(e) => old(e.target.value)}
          required
        />
      </label>
      <div className="formgrid">
        <label className="field">
          新密码
          <input
            type="password"
            autoComplete="new-password"
            value={pin}
            minLength={8}
            maxLength={80}
            onChange={(e) => change(e.target.value)}
            required
          />
        </label>
        <label className="field">
          确认新密码
          <input
            type="password"
            autoComplete="new-password"
            value={repeat}
            minLength={8}
            maxLength={80}
            onChange={(e) => again(e.target.value)}
            required
          />
        </label>
      </div>
      <button
        type="submit"
        className="primary"
        disabled={busy || !oldPin || pin.length < 8 || !repeat}
      >
        保存新密码
      </button>
    </form>
  )
}
export function Settings() {
  const { info, menu, run, toast, busy, refresh } = useShop()
  const [shop, rename] = useState(menu.name),
    [tables, how] = useState(String(menu.tables)),
    [open, accept] = useState(menu.open)
  const [pin, pass] = useState(''),
    [second, repeat] = useState(''),
    [dialog, show] = useState(''),
    [error, warn] = useState(''),
    [file, backed] = useState('')
  const pc = useData<PC | null>(info.local ? 'manage/pc/status' : '', null)
  const init = info.trial && pc && !pc.setup
  function save() {
    void run(async () => {
      await api('manage/shop', { name: shop, tables: Number(tables), open, version: menu.version })
      toast('门店设置已更新')
    })
  }
  function change() {
    void run(async () => {
      try {
        if (dialog === 'mode') {
          await api('manage/pc/mode', { confirm: true, pin, mode: info.trial ? 'shop' : 'trial' })
          location.hash = 'owner'
          location.reload()
        } else {
          await api('manage/pc/' + dialog, {})
          toast(dialog === 'rotate' ? '桌码已更换，请重新打印' : '已撤销其他设备的店员权限')
          show('')
        }
      } catch (e: any) {
        warn(e.message)
      }
    })
  }
  function ask(k: string) {
    pass('')
    repeat('')
    warn('')
    show(k)
  }
  return (
    <div className="stack">
      {info.ownerName && <Account />}
      <section className="surface">
        <h2>门店资料</h2>
        <div className="formgrid">
          <label className="field">
            店名
            <input maxLength={28} value={shop} onChange={(e) => rename(e.target.value)} />
          </label>
          <label className="field">
            桌数（1–200）
            <input
              type="number"
              min={1}
              max={200}
              value={tables}
              onChange={(e) => how(e.target.value)}
            />
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={open} onChange={(e) => accept(e.target.checked)} />
          开放接单
        </label>
        <button
          className="primary"
          onClick={save}
          disabled={busy || !shop.trim() || +tables < 1 || +tables > 200}
        >
          保存门店设置
        </button>
      </section>
      <section className="surface">
        <div className="row between">
          <h2>本机智能体</h2>
          <span className="badge">{info.model.name}</span>
        </div>
        <p>
          对话模型 ·{' '}
          {
            (
              {
                ready: '已载入',
                busy: '正在回答',
                starting: '正在载入',
                idle: '本机可用，按需载入',
                missing: '未装本机模型，精确指令仍可使用',
                retry: '载入中断，下一次提问重试',
              } as any
            )[info.model.state]
          }
        </p>
        <p>普通话识别 · {info.speech ? 'Paraformer 已就绪' : '请检查本机语音组件'}</p>
        <small>聊天不自动发单、收款或改价。语音结束后交给门店电脑处理，识别文字可以更改。</small>
        <button className="text" onClick={() => to('helper')}>
          试问小陶
          <ArrowRight />
        </button>
      </section>
      {pc && (
        <>
          <section className="surface">
            <div className="row between">
              <h2>店员与手机</h2>
              <span className="badge">{pc.address ? '连接已开启' : '仅本机'}</span>
            </div>
            <p>当前有 {pc.paired} 个店员会话（含本机）。配对一次有效，店员会话持续 12 小时。</p>
            <div className="row wrap">
              <button className="primary" onClick={() => to('install')}>
                <QrCode />
                连接手机
              </button>
              <button className="ghost" onClick={() => ask('revoke')}>
                撤销其他设备
              </button>
              <button className="text red" onClick={() => ask('rotate')}>
                更换全部桌码
              </button>
            </div>
          </section>
          <section className="surface">
            <h2>{info.trial ? '试用账本' : '营业账本'}</h2>
            <p>
              两套账本、会员、桌码和菜单相互独立。首次营业从空账开始，保留初始菜单供你调整。切换会断开手机连接，并退出店员账号。
            </p>
            {pc.active > 0 && (
              <p className="warn">还有 {pc.active} 单未处理完，完成或取消后才能切换。</p>
            )}
            <div className="row wrap">
              <button
                className="primary"
                disabled={busy || pc.active > 0}
                onClick={() => ask('mode')}
              >
                {info.trial ? '切到正式营业' : '返回试用账本'}
              </button>
              <button
                className="ghost"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const b = await api('manage/pc/backup', {})
                    backed(b.name)
                  })
                }
              >
                <FileDown />
                本机备份
              </button>
            </div>
            {file && (
              <p className="success">
                已备份至安装目录下 local / backups / {file}。该文件含店务数据，请妥善保管。
              </p>
            )}
          </section>
        </>
      )}
      <button className="ghost full" onClick={() => to('audit')}>
        <History />
        查看操作记录
      </button>
      {dialog && (
        <Sheet
          title={
            dialog === 'mode'
              ? info.trial
                ? '切换到营业账本'
                : '切换到试用账本'
              : dialog === 'rotate'
                ? '更换全部桌码？'
                : '撤销其他店员会话？'
          }
          close={() => show('')}
        >
          {dialog === 'mode' ? (
            <>
              <p>
                {init
                  ? '请设置正式营业账本的店主口令。至少 8 位，仅保存在这台电脑，请妥善记录。'
                  : '请输入营业账本的店主口令。切换不会删除原来的账本。'}
              </p>
              <label className="field">
                {init ? '设置店主口令' : '营业口令'}
                <input
                  type="password"
                  value={pin}
                  autoComplete={init ? 'new-password' : 'current-password'}
                  onChange={(e) => pass(e.target.value)}
                  maxLength={80}
                />
              </label>
              {init && (
                <label className="field">
                  再次输入
                  <input
                    type="password"
                    value={second}
                    autoComplete="new-password"
                    onChange={(e) => repeat(e.target.value)}
                    maxLength={80}
                  />
                </label>
              )}
              {init && second && second !== pin && <p className="warn">两次输入的口令不一致</p>}
            </>
          ) : (
            <p>
              {dialog === 'rotate'
                ? '之前的全部桌码会失效，需为每一桌重新打印。'
                : '其他设备的店主和后厨需要从本机重新扫码配对。顾客不受影响。'}
            </p>
          )}
          {error && <p className="warn">{error}</p>}
          <button
            className="primary full"
            onClick={change}
            disabled={
              busy || (dialog === 'mode' && (pin.trim().length < 8 || (!!init && second !== pin)))
            }
          >
            确认{dialog === 'mode' ? '切换' : dialog === 'rotate' ? '更换' : '撤销'}
          </button>
        </Sheet>
      )}
    </div>
  )
}
export function Audit() {
  const list = useData<any[]>('manage/audit', [])
  return (
    <div className="surface">
      <h2>近期店务操作</h2>
      <small>按时间倒序显示最近 60 条。</small>
      {list.map((x) => (
        <div key={x.id} className="split row between">
          <div className="grow">
            <b>
              {(
                {
                  paid: '线下收款',
                  cancel: '取消订单',
                  refund: '登记退款',
                  preparing: '接单制作',
                  ready: '已出餐',
                  completed: '取餐完成',
                } as any
              )[x.verb] || x.verb}
              　{x.subject}
            </b>
            <small>{({ kitchen: '后厨', owner: '店主' } as any)[x.actor] || x.actor}</small>
          </div>
          <small>{time(x.happened, true)}</small>
        </div>
      ))}
    </div>
  )
}
type Pair = { token: string; digits: string; expires: number; role: string }
function QR({ value, label }: { value: string; label: string }) {
  const [zoom, show] = useState(false)
  const qr = (
    <QRCodeSVG value={value} title={label} size={205} minVersion={4} level="M" marginSize={4} />
  )
  return (
    <>
      <button
        className="qrcard"
        type="button"
        onClick={() => show(true)}
        aria-label={'放大二维码 · ' + label}
      >
        {qr}
        <b>{label}</b>
        <small>点此放大</small>
      </button>
      {zoom && (
        <Sheet title={label} close={() => show(false)}>
          <div className="qr-large">{qr}</div>
          <p>
            {value.includes('/#connect/')
              ? '此码只供店员一次配对，请勿转发或张贴。'
              : value.includes('/download/')
                ? '请用手机浏览器扫码下载安卓安装包。'
                : '连上店内 Wi-Fi，用微信扫一扫或手机浏览器扫码。请核对桌号再点餐。'}
          </p>
          <button className="ghost full" onClick={() => show(false)}>
            收起大图
          </button>
        </Sheet>
      )}
    </>
  )
}
export function Downloads() {
  const [links, load] = useState<any[]>([])
  useEffect(() => {
    void fetch('/download-info')
      .then((r) => r.json())
      .then(load)
      .catch(() => {})
  }, [])
  const { info } = useShop()
  return (
    <section className="surface">
      <h2>下载与留存</h2>
      {info.apk && (
        <a className="download" href="/download/taoxianju.apk" download>
          <Smartphone />
          <div className="grow">
            <b>陶仙居 · 安卓安装包</b>
            <small>APK · Android 8.0 及以上</small>
          </div>
          <Download />
        </a>
      )}
      {links
        .filter((x) => x.size)
        .map((x) => (
          <a key={x.key} className="download" href={'/download/' + x.key} download>
            <FileDown />
            <div className="grow">
              <b>{x.name}</b>
              <small>{(x.size / 1048576).toFixed(1)} MB</small>
            </div>
            <Download />
          </a>
        ))}
    </section>
  )
}
export function Install() {
  const { info, menu, run, busy, toast, page, seat: currentSeat } = useShop()
  const scan = page === 'scan'
  const pc = useData<PC | null>(info.local ? 'manage/pc/status' : '', null)
  const [ip, select] = useState(''),
    [seat, change] = useState(
      currentSeat.number && +currentSeat.number <= menu.tables
        ? currentSeat.number
        : tableNo(Math.min(3, menu.tables)),
    ),
    [pair, code] = useState<Pair | null>(null),
    [seconds, tick] = useState(0)
  const data = useData<{ url: string; key: string; table: string } | null>(
    info.local ? 'manage/table/' + seat : '',
    null,
  )
  const [print, setPrint] = useState(false)
  const [sheet, notes] = useState<{ key: string; table: string }[]>([])
  useEffect(() => {
    if (!pair) return
    const update = () => {
      const n = Math.max(0, Math.ceil((pair.expires - now()) / 1000))
      tick(n)
      if (!n) code(null)
    }
    update()
    const timer = setInterval(update, 1000)
    return () => clearInterval(timer)
  }, [pair])
  const connect = () =>
    run(async () => {
      const active = pc?.address
      await api('manage/pc/lan', {
        enabled: !active,
        ip: ip || pc?.ips.find((x) => x.name === 'WLAN')?.ip || pc?.ips[0]?.ip,
      })
      code(null)
      toast(active ? '已关闭局域网入口' : '已开放给门店局域网')
    })
  const gen = (role: string) =>
    run(async () => {
      code(await api('manage/pc/pair', { role }))
    })
  if (!info.local) return <Blank title="请到门店电脑扫码配对" />
  if (!pc) return <div className="surface">正在读取本机连接…</div>
  const selected = ip || pc.ips.find((x) => x.name === 'WLAN')?.ip || pc.ips[0]?.ip
  const host = pc.address
  const displayHost = host || ''
  const tableLink = (table: string, key: string) => displayHost + '/?table=' + table + '&k=' + key
  async function printAll() {
    const list = []
    for (let i = 1; i <= menu.tables; i += 8)
      list.push(
        ...(await Promise.all(
          Array.from({ length: Math.min(menu.tables - i + 1, 8) }, (_, k) =>
            api('manage/table/' + tableNo(i + k)),
          ),
        )),
      )
    notes(list)
    setPrint(true)
    setTimeout(() => {
      window.print()
      setPrint(false)
    }, 400)
  }
  return (
    <div className={scan ? 'stack wechat-setup' : 'stack'}>
      <section className="surface">
        <div className="row between wrap">
          <h2>{scan ? '本机点餐服务器' : '1　打开手机连接'}</h2>
          <span className="badge">{host ? '已开启' : '仅电脑本机'}</span>
        </div>
        <p>
          电脑和手机连同一个可信 Wi-Fi。请保持门店电脑开机。局域网连接使用
          HTTP，请勿在公共网络开启。
        </p>
        {pc.waitingRedmi && !host && (
          <div className="quota-note">
            <b>正在等你的红米热点</b>
            <p>
              电脑切回上次的红米专用热点后，会核对地址和防火墙，验证通过后自动显示 03
              桌微信点餐码。酒店 Wi-Fi 下请勿开启局域网。
            </p>
            <button
              className="text"
              onClick={() =>
                run(async () => {
                  await api('manage/pc/lan', { enabled: false })
                  toast('已取消等候热点')
                })
              }
            >
              取消等候
            </button>
          </div>
        )}
        {!host &&
          !pc.waitingRedmi &&
          (pc.ips.length ? (
            <label className="field">
              本机网卡
              <select value={selected} onChange={(e) => select(e.target.value)}>
                {pc.ips.map((x) => (
                  <option key={x.ip} value={x.ip}>
                    {x.name} · {x.ip}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="warn">未检测到局域网地址，请先连接本地 Wi-Fi。</div>
          ))}
        {host && (
          <p className="soft">
            <b>{host}</b>
            <small>电脑地址变动后请重开连接并重新生成桌码。</small>
          </p>
        )}
        <button
          className={host ? 'ghost' : 'primary'}
          disabled={busy || !!pc.waitingRedmi || (!host && !pc.ips.length)}
          onClick={connect}
        >
          {host ? <WifiOff /> : <Wifi />}
          {host ? '关闭手机连接' : pc.waitingRedmi ? '等待红米热点验证' : '开启局域网连接'}
        </button>
        {scan && (
          <div className="scan-steps">
            <h3>微信扫一扫，直接点餐</h3>
            <p>① 在电脑开启局域网连接，选好桌号。</p>
            <p>② 顾客用微信扫桌码，核对桌号后下单。无需安装 APP。</p>
            <p>③ 电脑打开接单后厨，查看取餐号和备注。</p>
            <button className="ghost" onClick={() => to('queue')}>
              查看接单后厨
              <ArrowRight />
            </button>
            <p>
              <small>
                若微信未打开网页，改用手机浏览器扫码。电脑和手机必须可以在局域网内互相访问。
              </small>
            </p>
          </div>
        )}
      </section>
      <div className={scan ? 'scan-table' : 'twocol'}>
        {!scan && (
          <section className="surface">
            <h2>2　安装安卓 APP（可选）</h2>
            <p>仅需点餐可直接用微信扫桌码。需要安装时，请用手机浏览器扫下载码。</p>
            {!info.apk ? (
              <p className="warn">安装包暂未放入下载目录。</p>
            ) : host ? (
              <>
                <QR value={host + '/download/taoxianju.apk'} label="手机扫码下载 APK" />
                <small>{host}/download/taoxianju.apk</small>
              </>
            ) : (
              <p className="soft">打开连接后显示手机可用下载码。</p>
            )}
            {info.apk && (
              <a className="text" download href="/download/taoxianju.apk">
                <Download />
                在电脑上下载 APK
              </a>
            )}
          </section>
        )}
        <section className="surface">
          <h2>{scan ? menu.name + ' · ' + seat + ' 桌' : '3　顾客扫桌码'}</h2>
          {scan ? (
            <p className={host ? 'soft' : 'warn'}>
              {host
                ? '已开启 · 请用微信扫一扫进入菜单'
                : '仅预览 · 开启局域网连接后，手机才能扫码访问'}
            </p>
          ) : (
            <p>用微信、手机浏览器或陶仙居 APP 扫本桌码即可点餐。</p>
          )}
          <label className="row between">
            用餐桌号
            <select className="short" value={seat} onChange={(e) => change(e.target.value)}>
              {Array.from({ length: menu.tables }, (_, i) => tableNo(i + 1)).map((n) => (
                <option key={n} value={n}>
                  {n} 桌
                </option>
              ))}
            </select>
          </label>
          {displayHost && data && data.table === seat ? (
            <>
              <QR value={tableLink(seat, data.key)} label={menu.name + ' · ' + seat + ' 桌'} />
              {scan && (
                <label className="field">
                  本桌链接 · 电脑地址变化后请重新生成
                  <input
                    readOnly
                    value={tableLink(seat, data.key)}
                    onFocus={(e) => e.target.select()}
                  />
                </label>
              )}
              {host && (
                <div className="row wrap">
                  <button
                    className="text"
                    onClick={() => {
                      notes([data])
                      setPrint(true)
                      setTimeout(() => {
                        window.print()
                        setPrint(false)
                      }, 200)
                    }}
                  >
                    <Printer />
                    打印本桌
                  </button>
                  <button className="text" disabled={busy} onClick={() => run(printAll)}>
                    打印全部 {menu.tables} 桌
                  </button>
                </div>
              )}
            </>
          ) : (
            <p>
              请先连接你自己的手机热点或可信店内 Wi-Fi，然后开启局域网连接。连接前不会显示无效桌码。
            </p>
          )}
        </section>
      </div>
      {!scan && (
        <>
          <section className="surface">
            <h2>4　配对店员设备</h2>
            <p>
              单次配对码有效期 90 秒，用陶仙居 APP 扫描，或在手机点餐页的“店长登录”输入 8
              位码。店长可改菜、调价和回复评价，后厨仅负责接单与取餐。请勿把配对码贴到餐桌。
            </p>
            <div className="row wrap">
              <button className="primary" disabled={!host || busy} onClick={() => gen('kitchen')}>
                生成后厨码
              </button>
              <button className="ghost" disabled={!host || busy} onClick={() => gen('owner')}>
                生成店长码
              </button>
            </div>
            {pair && host && (
              <div className="soft">
                <QR
                  value={host + '/#connect/' + pair.token}
                  label={
                    (pair.role === 'owner' ? '店主' : '后厨') + '专用 · ' + seconds + ' 秒后过期'
                  }
                />
                <div className="pairDigits">
                  <span>手机登录码</span>
                  <strong>
                    {pair.digits.slice(0, 4)} {pair.digits.slice(4)}
                  </strong>
                  <small>二维码和数字码共用一次登录机会。请勿给顾客查看。</small>
                </div>
                <button className="text" onClick={() => code(null)}>
                  收起二维码
                </button>
              </div>
            )}
          </section>
          <details className="surface">
            <summary>手机连不上时</summary>
            <p>
              请检查电脑与手机是否在同一网络，并关闭移动数据或代理后重试。访客 Wi-Fi
              可能限制设备互访。若系统提示防火墙权限，请只在可信专用网络允许本程序，保留防火墙。
            </p>
          </details>
          <Downloads />
        </>
      )}
      {print && host && (
        <div className="print-only print-tables">
          {sheet.map((s) => (
            <QR
              key={s.table}
              value={tableLink(s.table, s.key)}
              label={menu.name + ' · ' + s.table + ' 桌 · 扫码点餐'}
            />
          ))}
        </div>
      )}
    </div>
  )
}

const orders = ['17', '18', '19', '20', '21'] as const
const livePages = { 17: 'menu', 18: 'books', 19: 'feedback', 20: 'proof', 21: 'members' }
const numbers = { 17: '扫码点单', 18: '记账备料', 19: '评价回复', 20: '海报图文', 21: '复购会员' }
const newChecks = {
  17: [
    '点单并在后厨页接单，复核桌号、金额与备注',
    '改价、售罄、库存预留和取消后返还',
    '两人预算组合、换饮料、自动拦截超额',
  ],
  18: [
    '合成普通话记账 14 句，结构化结果 14 句匹配',
    '另测 10 句合成点餐与店务话术，纠错后 10 句逐字匹配',
    '切换天气并展开计算依据，核对收支明细和图表',
  ],
  19: [
    '完成取餐后打 1 到 5 星，查看店内收到的内容',
    '店主修改草稿，直接发送，顾客端查看原星级和回复',
    '外部评价只在本机保存，不代发',
  ],
  20: [
    '打开两张 A2 海报与 A3 菜单，核对尺寸和 AI 标识',
    '查看六张社交图、文案和可编辑源文件',
    '未做实体打样，印前仍需核对色彩与裁切',
  ],
  21: [
    '一键入会，会员主动开关站内消息',
    '检查入会券、生日券与回访券，实收返分，退款冲销',
    '复购率按有实收未退订单的人数计算',
  ],
}
export function Proof() {
  const { info, run, busy } = useShop()
  const [n, select] = useState<(typeof orders)[number]>(() => get('proof-number', '17', true)),
    [idx, choose] = useState(0),
    [zoom, expand] = useState(false)
  const [ticks, save] = useState<Record<string, boolean>>(() => get('checked', {}))
  const [notes, setNotes] = useState<Record<string, string>>(() => get('proof-notes', {}))
  const [start, begin] = useState(() => get('proof-start', 0, true)),
    [used, record] = useState(() => get('proof-seconds', 0, true)),
    [clock, setTime] = useState(() => Date.now())
  useEffect(() => {
    put('proof-start', start, true)
    put('proof-seconds', used, true)
    put('proof-number', n, true)
  }, [start, used, n])
  function download() {
    const doc = [
      '# 陶仙居 · 现场自查记录',
      info.today,
      '仅供核对，不代表导师验收、评分或已提交。',
      '',
    ]
    for (const id of orders) {
      const c = criteria[id]
      doc.push('## #' + id + ' ' + c.title, '', '要求交付', c.deliver, '', '评分项')
      for (const [j, [name, weight]] of c.checks.entries())
        doc.push(
          '- [' + (ticks[id + '-' + j] ? 'x' : ' ') + '] ' + name + '（权重 ' + weight + '）',
        )
      doc.push(
        '',
        '现场备注',
        notes[id]?.trim() || '尚未填写',
        '',
        '原单实测',
        c.tests,
        '',
        '原单限制',
        c.limits,
        '',
        '原单红线',
        c.red,
        '',
      )
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob(['\ufeff' + doc.join('\r\n')], { type: 'text/markdown;charset=utf-8' }),
    )
    a.download = '陶仙居-五单现场自查-' + info.today + '.md'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  function openDemo() {
    void run(async () => {
      await api('manage/pc/classic', {})
      location.href = 'http://127.0.0.1:3006/#run/' + n
    })
  }
  useEffect(() => {
    if (start) {
      const t = setInterval(() => setTime(Date.now()), 250)
      return () => clearInterval(t)
    }
  }, [start])
  const seconds = Math.max(0, 300 - Math.floor((used + (start ? clock - start : 0)) / 1000))
  const item =
      n === '20'
        ? {
            ...criteria[n],
            names: ['作品总览', '小红书图文', '门店海报', '试用菜单', '现场复核'],
            tips: [
              '点开九张图片查看或下载。',
              '切换三篇文案，编辑后保存。',
              '检查两张 A2 竖版海报。',
              '核对 A3 试用菜单和价格。',
              '点击计时器和检查项。',
            ],
            speech: studioDocs.五分钟演示稿,
          }
        : criteria[n],
    path = '/review/' + n + '/'
  const preview = (i: number) =>
    n === '20' ? '/review/studio20/s' + (i + 1) + '.png' : path + '0' + (i + 1) + '.png'
  const done = item.checks.filter((_, i) => ticks[n + '-' + i]).length
  function mark(i: number, v: boolean) {
    const next = { ...ticks, [n + '-' + i]: v }
    save(next)
    put('checked', next)
  }
  const shot = (i: number) => (
    <img src={preview(i)} alt={'关键截图 ' + (i + 1) + ' ' + item.names[i]} />
  )
  if (!info.local) return <Blank title="请在电脑本机打开复核材料" />
  return (
    <div className="stack">
      <section className="surface">
        <div className="row between wrap">
          <div>
            <h2>五单现场复核</h2>
            <small>原始样例与本机营业数据隔离。勾选仅供自查，未代提交。</small>
          </div>
          <div className="row">
            <strong className="clock">
              {tableNo(Math.floor(seconds / 60))}:{tableNo(seconds % 60)}
            </strong>
            <button
              className="ghost"
              onClick={() => {
                if (start) {
                  record(used + Date.now() - start)
                  begin(0)
                } else {
                  if (seconds === 0) record(0)
                  begin(Date.now())
                  setTime(Date.now())
                }
              }}
            >
              {start ? <Pause /> : <Play />}
              {start ? '暂停' : '演示'}
            </button>
            <button
              className="round"
              aria-label="重置演示计时"
              onClick={() => {
                begin(0)
                record(0)
              }}
            >
              <RefreshCw />
            </button>
          </div>
        </div>
        <div className="tabs">
          {orders.map((k) => (
            <button
              className={k === n ? 'on' : ''}
              key={k}
              onClick={() => {
                select(k)
                choose(0)
                begin(0)
                record(0)
              }}
            >
              #{k} {numbers[k]}
            </button>
          ))}
        </div>
      </section>
      <div className="proofgrid">
        <section className="surface">
          <div className="row between">
            <b className="badge">
              {item.seat} · {item.grade} 级 · {item.score} 分
            </b>
            <small>#{n}</small>
          </div>
          <h2>{item.title}</h2>
          <p className="pre">{item.aim}</p>
          {n === '20' && (
            <div className="row wrap">
              <button className="primary" onClick={() => to('works')}>
                打开 #20 作品总览
              </button>
              <a
                className="ghost button"
                download="陶仙居-20-作品及复核.zip"
                href="/review/studio20/all.zip"
              >
                <Download />
                下载全套材料
              </a>
            </div>
          )}
          {n === '21' && (
            <button className="ghost" onClick={() => to('club')}>
              顾客入会领券
            </button>
          )}
          <h3>材料要求</h3>
          <p className="pre">{item.deliver}</p>
          <div className="row wrap">
            {n === '20' ? (
              <a className="primary button" href="/order-20/" target="_blank" rel="noreferrer">
                原版海报和图文
                <ExternalLink />
              </a>
            ) : (
              <button className="primary" onClick={() => to(livePages[n])}>
                试用店务功能
                <ArrowRight />
              </button>
            )}
            {n !== '20' && (
              <a className="ghost button" href={'/review/' + n + '.zip'} download>
                <Download />
                原版材料
              </a>
            )}
            <a
              className="text"
              href={n === '20' ? '/review/studio20/doc0.txt' : path + '一页说明.pdf'}
              target="_blank"
              rel="noreferrer"
            >
              一页说明
              <ExternalLink />
            </a>
          </div>
          <div className="dashed" />
          <h3>本机版可演示</h3>
          {newChecks[n].map((v) => (
            <p className="checkline" key={v}>
              <ChevronRight />
              {v}
            </p>
          ))}
          {n === '18' && <small>语音结果来自合成普通话自测，店内真人和噪声环境需另测。</small>}
          <button className="ghost full" disabled={busy} onClick={openDemo}>
            打开原应用与样例
            <ExternalLink />
          </button>
        </section>
        <section className="surface">
          <div className="row between">
            <h2>评分项</h2>
            <b>
              {done} / {item.checks.length} 已复核
            </b>
          </div>
          {item.checks.map(([x, y], i) => (
            <label className="check split" key={i}>
              <input
                type="checkbox"
                checked={!!ticks[n + '-' + i]}
                onChange={(e) => mark(i, e.target.checked)}
              />
              <span className="grow">{x}</span>
              <b>{y}</b>
            </label>
          ))}
          <label className="field">
            现场备注
            <textarea
              value={notes[n] || ''}
              maxLength={1200}
              placeholder="记录演示结果、核对人或需要补充的材料"
              onChange={(e) => {
                const d = { ...notes, [n]: e.target.value }
                setNotes(d)
                put('proof-notes', d)
              }}
            />
          </label>
          <button className="ghost full" onClick={download}>
            <Download />
            导出五单自查记录
          </button>
          <div className="soft">
            <b>红线自查</b>
            <p>{item.red}</p>
          </div>
        </section>
      </div>
      <section className="surface">
        <div className="row between wrap">
          <h2>
            {n === '20' ? '新版' : '原单'}关键截图 · {idx + 1}/5
          </h2>
          <div className="row">
            <button aria-label="上一张" className="round" onClick={() => choose((idx + 4) % 5)}>
              <ChevronLeft />
            </button>
            <button aria-label="下一张" className="round" onClick={() => choose((idx + 1) % 5)}>
              <ChevronRight />
            </button>
          </div>
        </div>
        <div className="strip">
          {item.names.map((name, i) => (
            <button key={name} className={idx === i ? 'on' : ''} onClick={() => choose(i)}>
              {shot(i)}
              <small>{name}</small>
            </button>
          ))}
        </div>
        <button aria-label="放大查看截图" className="shot" onClick={() => expand(true)}>
          {shot(idx)}
        </button>
        <p>{item.tips[idx]}</p>
        <details>
          <summary>五分钟演示稿</summary>
          <p className="pre">{item.speech.replace(/^#+ /gm, '')}</p>
        </details>
        <details>
          <summary>原单实测与限制</summary>
          <p>{item.tests}</p>
          <p>{item.limits}</p>
          <p className="pre">{item.safety.replace(/^#+ /gm, '')}</p>
        </details>
        <details>
          <summary>原应用和样例</summary>
          <p>
            原版保留 #18 的 30 天样例、#19 的 50 条评价及各单演示场景。请在 3006
            端口的原应用中操作样例。
          </p>
          <button className="text" onClick={openDemo} disabled={busy}>
            在本机打开原版 #{n}
            <ExternalLink />
          </button>
        </details>
      </section>
      <Downloads />
      {zoom && (
        <Sheet title={item.names[idx]} close={() => expand(false)} wide>
          <div className="shot">{shot(idx)}</div>
          <a href={preview(idx)} target="_blank" rel="noreferrer" className="text">
            打开原图
            <ExternalLink />
          </a>
        </Sheet>
      )}
    </div>
  )
}
