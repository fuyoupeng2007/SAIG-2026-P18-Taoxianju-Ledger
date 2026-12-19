import { useEffect, useRef, useState } from 'react'
import {
  Sun,
  Moon,
  BookOpen,
  X,
  ArrowUpRight,
  Copy,
  Check,
  Database,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'

export type Theme = 'light' | 'dark'
const STORAGE_KEY = 'taoxianju_theme'
const THEME_EVENT = 'txj:theme-change'
const GUIDE_EVENT = 'txj:open-guide'
export const FILL_PROMPT_EVENT = 'txj:fill-prompt'

type DbOverview = {
  ok: boolean
  table_count: number
  total_rows: number
  journal_mode: string
  foreign_keys: boolean
  tables: { name: string; rows: number }[]
}

function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

export function applyTheme(next: Theme) {
  document.documentElement.setAttribute('data-theme', next)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', next === 'dark' ? '#141210' : '#f7f1e5')
  try {
    localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // ignore storage errors in restricted contexts
  }
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: next }))
}

export function openDemoGuide() {
  window.dispatchEvent(new CustomEvent(GUIDE_EVENT))
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(readTheme)

  useEffect(() => {
    applyTheme(readTheme())
    const onCustom = (e: Event) => {
      const next = (e as CustomEvent<Theme>).detail
      if (next === 'light' || next === 'dark') setTheme(next)
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && (e.newValue === 'light' || e.newValue === 'dark')) {
        document.documentElement.setAttribute('data-theme', e.newValue)
        const meta = document.querySelector('meta[name="theme-color"]')
        if (meta) meta.setAttribute('content', e.newValue === 'dark' ? '#141210' : '#f7f1e5')
        setTheme(e.newValue)
      }
    }
    window.addEventListener(THEME_EVENT, onCustom)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(THEME_EVENT, onCustom)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const toggle = () => applyTheme(theme === 'dark' ? 'light' : 'dark')
  return { theme, toggle }
}

const quickEntries = [
  { label: '顾客点单 #17', href: '/order?table=03', tag: '手机端', desc: '扫码点餐 · 智能问询' },
  { label: '店主管理 #17', href: '/admin', tag: '改价/桌码', desc: '菜品编辑 · 售罄同步' },
  { label: '后厨出单 #17', href: '/kitchen', tag: '接单/播报', desc: '实时小票 · 状态推进' },
  { label: '三屏演示 #17', href: '/demo-split', tag: '宽屏联动', desc: '顾客/店主/后厨同屏' },
  { label: '语音账本 #18', href: '/ledger', tag: '记账/备料', desc: '口述收支 · 经营报表' },
  { label: '评价回信 #19', href: '/reviews', tag: '五星分类', desc: '拟写回复 · 模拟发送' },
  { label: '门店物料 #20', href: '/order-20/index.html', tag: '海报/菜单', desc: '打印稿 · 六图笔记' },
  { label: '街坊会员 #21', href: '/members', tag: '积分/同意', desc: '入会核销 · 复购统计' },
]

const samplePrompts = [
  {
    text: '两大碗炸酱面加一个卤蛋，两杯豆浆',
    note: '组合点单 + 大份加价自动算账',
  },
  {
    text: '长辈推荐，清淡点',
    note: '筛选清淡不辣菜品',
  },
  {
    text: '小孩子不吃辣',
    note: '排除辣口菜品',
  },
  {
    text: '我吃素',
    note: '纯素菜品过滤',
  },
  {
    text: '花生过敏',
    note: '离线规则安全提示（不承诺过敏安全）',
  },
]

const steps = [
  {
    title: '① 顾客点单（/order?table=03）',
    detail: '可点选分类加购，或点击下方「示例指令」填入问询框体验组合点单、清淡/去辣/素食推荐与过敏安全提示；核对下单仅记录订单，无真实支付。',
  },
  {
    title: '② 店主改价与售罄（/admin）',
    detail: '切换价格或售罄状态，通过 WebSocket 实时同步到顾客端餐篮（变价/售罄自动拦截提示），也可在「桌码」生成手机局域网扫码牌。',
  },
  {
    title: '③ 后厨接单出餐（/kitchen）',
    detail: '开启提示音播报，按「接单制作 → 通知取餐 → 完成订单」推进状态，支持浏览器小票打印预览。',
  },
  {
    title: '④ 三屏联动与 #18–#21 店务',
    detail: '打开三屏演示同屏观察实时联动；在首页直达 #18 语音账本（需先建本地演示账号）、#19 评价回信、#20 门店物料与 #21 街坊会员。',
  },
]

function DemoGuideModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [copied, setCopied] = useState<string>('')
  const [dbInfo, setDbInfo] = useState<DbOverview | null>(null)
  const [dbErr, setDbErr] = useState('')
  const [checkingDb, setCheckingDb] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  if (!open) return null

  const onOrderPage = location.pathname === '/order'

  async function fillOrOpen(text: string) {
    try {
      await navigator.clipboard?.writeText(text)
    } catch {
      // clipboard may be blocked in non-HTTPS contexts
    }
    if (onOrderPage) {
      window.dispatchEvent(new CustomEvent(FILL_PROMPT_EVENT, { detail: text }))
      setCopied(text)
      setTimeout(() => {
        setCopied('')
        onClose()
      }, 350)
      return
    }
    setCopied(text)
    location.href = '/order?table=03&q=' + encodeURIComponent(text)
  }

  async function copyText(text: string) {
    try {
      await navigator.clipboard?.writeText(text)
      setCopied(text)
      setTimeout(() => setCopied(''), 1400)
    } catch {
      setCopied('')
    }
  }

  async function checkDb() {
    setCheckingDb(true)
    setDbErr('')
    try {
      const res = await fetch('/api/db/overview')
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const data = (await res.json()) as DbOverview
      setDbInfo(data)
    } catch {
      setDbErr('暂未连接后端服务，请确认已运行 npm start（8006 端口）。')
    } finally {
      setCheckingDb(false)
    }
  }

  return (
    <dialog
      ref={ref}
      className="txj-guide-dialog"
      aria-label="演示指南与快速开始"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div className="txj-guide-head">
        <div>
          <span className="txj-guide-badge">
            <Sparkles /> #17–#21 陶仙居小店智能体
          </span>
          <h2>演示指南 · 快速开始</h2>
        </div>
        <button type="button" className="icon txj-guide-close" aria-label="关闭演示指南" onClick={onClose}>
          <X />
        </button>
      </div>

      <div className="txj-guide-body">
        <section className="txj-guide-section">
          <h3>一键进入各端</h3>
          <div className="txj-guide-grid">
            {quickEntries.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="txj-guide-card"
                onClick={() => onClose()}
              >
                <div className="txj-guide-card-top">
                  <strong>{item.label}</strong>
                  <ArrowUpRight />
                </div>
                <small>{item.desc}</small>
                <span className="txj-guide-tag">{item.tag}</span>
              </a>
            ))}
          </div>
        </section>

        <section className="txj-guide-section">
          <h3>分步演示指引（约 5 分钟）</h3>
          <ol className="txj-guide-steps">
            {steps.map((s) => (
              <li key={s.title}>
                <strong>{s.title}</strong>
                <p>{s.detail}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="txj-guide-section">
          <h3>示例指令（{onOrderPage ? '点击一键填入点单问询框' : '点击复制并跳转顾客端填入'}）</h3>
          <div className="txj-guide-prompts">
            {samplePrompts.map((p) => (
              <div key={p.text} className="txj-prompt-row">
                <div className="txj-prompt-text">
                  <strong>“{p.text}”</strong>
                  <small>{p.note}</small>
                </div>
                <div className="txj-prompt-actions">
                  <button type="button" onClick={() => copyText(p.text)} aria-label={'复制 ' + p.text}>
                    {copied === p.text ? <Check /> : <Copy />}
                    {copied === p.text ? '已复制' : '复制'}
                  </button>
                  <button type="button" className="primary" onClick={() => fillOrOpen(p.text)}>
                    {onOrderPage ? '一键填入' : '填入点单'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="txj-guide-section txj-guide-db">
          <div className="txj-guide-db-row">
            <div>
              <h3>
                <Database /> SQLite 数据库自检
              </h3>
              <small>只读接口 GET /api/db/overview（不改动演示数据）</small>
            </div>
            <button type="button" onClick={checkDb} disabled={checkingDb}>
              {checkingDb ? '查询中…' : '查看表清单'}
            </button>
          </div>
          {dbErr && <p className="txj-guide-err">{dbErr}</p>}
          {dbInfo && (
            <div className="txj-guide-db-result">
              <p>
                共 <b>{dbInfo.table_count}</b> 张表 · 合计 <b>{dbInfo.total_rows}</b> 行 · 日志模式{' '}
                <b>{dbInfo.journal_mode}</b> · 外键{' '}
                <b>{dbInfo.foreign_keys ? '已开启' : '关闭'}</b>
              </p>
              <div className="txj-db-chips">
                {dbInfo.tables.map((t) => (
                  <span key={t.name}>
                    {t.name} ({t.rows})
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        <div className="txj-guide-redline">
          <ShieldCheck />
          <span>
            <b>合规红线（#17–#21）：</b>无真实支付；#17/#20 禁极限词与功效词、AI 图须标「AI 生成」且不用明星肖像/他人作品；#18 账目仅存店主自有账户；#19 不生成假评价、不刷好评、回复不泄隐私且须店主确认；#21 未经同意禁发任何消息；全部本地离线演示，无外网付费 API 或密钥。
          </span>
        </div>
      </div>
    </dialog>
  )
}

export function GlobalShell() {
  const { theme, toggle } = useTheme()
  const [guideOpen, setGuideOpen] = useState(false)
  const isTop = window.self === window.top
  const isOrder = location.pathname === '/order'

  useEffect(() => {
    const open = () => setGuideOpen(true)
    window.addEventListener(GUIDE_EVENT, open)
    return () => window.removeEventListener(GUIDE_EVENT, open)
  }, [])

  if (!isTop) return null

  return (
    <>
      <div
        className={'txj-dock ' + (isOrder ? 'txj-dock-order' : '')}
        role="region"
        aria-label="快捷工具"
      >
        <button
          type="button"
          className="txj-dock-btn"
          onClick={toggle}
          aria-pressed={theme === 'dark'}
          aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
          title={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
        >
          {theme === 'dark' ? <Sun /> : <Moon />}
          <span>{theme === 'dark' ? '浅色' : '深色'}</span>
        </button>
        <button
          type="button"
          className="txj-dock-btn txj-dock-guide"
          onClick={() => setGuideOpen(true)}
          aria-label="打开演示指南"
        >
          <BookOpen />
          <span>演示指南</span>
        </button>
      </div>
      <DemoGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </>
  )
}
