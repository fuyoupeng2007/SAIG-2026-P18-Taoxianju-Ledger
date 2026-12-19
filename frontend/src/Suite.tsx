import { useState, useEffect, useRef } from 'react'
import {
  ArrowUpRight,
  ArrowLeft,
  ClipboardCheck,
  Clock3,
  Download,
  ChevronRight,
  Images,
  X,
  RotateCcw,
  Play,
  Pause,
  Store,
  Maximize2,
  BookOpen,
} from 'lucide-react'
import { openDemoGuide } from './Shell'
import rules from './criteria.json'
import ratings from './ratings.json'
const speechCases = [
  '卖了三碗热干面',
  '卖了五碗炸酱面',
  '卖了六杯豆浆',
  '卖了八个卤蛋',
  '卖了十二碗牛肉汤面',
  '卖了十碗青菜汤面',
  '进了五斤青菜十元',
  '买了十斤面条五十元',
  '买了三斤牛肉九十元',
  '进了八斤黄豆四十元',
]
const reference = [21, 80, 18, 16, 240, 90, -10, -50, -90, -40]
function voiceRecord(k: number) {
  return localStorage.getItem('txj.voice.' + k) || '未测'
}
import './suite.css'
type N = keyof typeof rules
const ids = Object.keys(rules) as N[]
const paths = [
  '/demo-split',
  '/ledger',
  '/reviews',
  '/order-20/index.html',
  '/members',
  '/order?table=03',
  '/admin',
  '/kitchen',
]
const titles = [
  '扫码点单',
  '语音账本',
  '评价回信',
  '门店物料',
  '街坊会员',
  '顾客点单',
  '店主管理',
  '后厨出单',
]
const intros = [
  '顾客点单、店主改价、后厨收单，三屏实时联动。',
  '口述收支，核对报表与备料',
  '五星分类，改好直接模拟发送',
  '海报、菜单和六图笔记',
  '入会、核销与复购统计',
]
const owner = (i: number) => ids[i < 5 ? i : 0]
const run = (i: number) => '#run/' + (17 + i)
const tabs = ['验收清单', '关键截图', '演示稿', '提交材料']
const fmt = (s: number) =>
  String(Math.floor(s / 60)).padStart(2, '0') +
  ':' +
  String(s % 60).padStart(2, '0')
function docs(t: string) {
  return t
    .split('\n')
    .map((l, i) =>
      l.startsWith('## ') ? (
        <h3 key={i}>{l.slice(3)}</h3>
      ) : l.startsWith('# ') ? null : (
        <p key={i}>{l.replace(/\[(.*?)\]\(.*?\)/g, '$1')}</p>
      ),
    )
}
function count(n: N) {
  return rules[n].checks.filter(
    (_, i) => localStorage.getItem('txj.check.' + n + '.' + i) === '1',
  ).length
}
function route() {
  const [m, id, t] = location.hash.slice(1).split('/')
  const i = Number(id) - 17
  return {
    mode: m === 'run' && paths[i] ? 'run' : m === 'check' ? 'check' : 'home',
    i: paths[i] ? i : 0,
    t: tabs[Number(t)] ? Number(t) : 0,
  }
}
function checkLink(n: N, t = 0) {
  return '#check/' + n + '/' + t
}
function Home() {
  return (
    <div className="stage">
      <div className="s-positioning">
        <div>
          <strong>#17–#21 陶仙居小店智能体</strong>
          <small>覆盖扫码点单、语音账本、评价回信、门店物料与街坊会员的一体化本地演示套件</small>
        </div>
        <div className="s-pos-pills">
          {ids.map((n, k) => (
            <a key={n} href={run(k)}>
              #{n} {titles[k]}
            </a>
          ))}
          <button type="button" className="s-guide-pill" onClick={openDemoGuide}>
            <BookOpen /> 演示指南
          </button>
        </div>
      </div>
      <section className="s-feature">
        <div>
          <span>陶仙居　 /　 鱼籽炸酱面</span>
          <h1>一碗面，三屏联动</h1>
          <p>{intros[0]}</p>
          <div className="s-actions">
            <a href={run(0)} className="s-gold">
              打开三屏演示 <ArrowUpRight />
            </a>
            <a href={checkLink('17')}>
              复核 #17 <ChevronRight />
            </a>
          </div>
        </div>
        <img alt="鱼籽炸酱面插画" src="/artwork/17.png" />
      </section>
      <div className="s-quick">
        <b>点单分屏</b>
        {paths.slice(5).map((path, j) => (
          <a key={path} href={run(j + 5)}>
            {titles[j + 5]}
            <ArrowUpRight />
          </a>
        ))}
      </div>
      <div className="s-heading">
        <h2>店务工具</h2>
        <a href={checkLink('20', 1)}>
          查看演示截图 <ChevronRight />
        </a>
      </div>
      <div className="s-tiles">
        {ids.slice(1).map((n, k) => (
          <a className="s-tile" href={run(k + 1)} key={n}>
            <img src={'/artwork/' + n + '.png'} alt="" />
            <div>
              <h3>
                {titles[k + 1]}
                <ArrowUpRight />
              </h3>
              <p>{intros[k + 1]}</p>
            </div>
          </a>
        ))}
      </div>
      <aside className="s-foot">
        <span>T03　小店与本地生活　·　模拟数据</span>
        <a href={checkLink('17', 3)}>
          5 份说明　/　25 张截图　/　5 份演示稿 <ChevronRight />
        </a>
      </aside>
    </div>
  )
}
function Review({ n, t, refresh }: { n: N; t: number; refresh: () => void }) {
  const r = rules[n],
    base = '/review/' + n + '/',
    i = ids.indexOf(n)
  const [shot, setShot] = useState(0),
    modal = useRef<HTMLDialogElement>(null)
  const [memo, write] = useState(localStorage.getItem('txj.memo.' + n) || '')
  const show = (i: number) => {
    setShot((i + 5) % 5)
    if (!modal.current?.open) modal.current?.showModal()
  }
  const url = (i: number) => base + '0' + (i + 1) + '.png'
  const exportReview = () => {
    const content = ids
      .map((id) => {
        const item = rules[id]
        return (
          '#' +
          id +
          ' ' +
          item.title +
          '\n' +
          item.checks
            .map(
              ([s, v], k) =>
                (localStorage.getItem('txj.check.' + id + '.' + k) === '1'
                  ? '[已复核] '
                  : '[待复核] ') +
                s +
                '（' +
                v +
                ' 分）',
            )
            .join('\n') +
          '\n红线提示　' +
          item.red +
          '\n现场记录　' +
          (localStorage.getItem('txj.memo.' + id) || '未填写')
        )
      })
      .join('\n\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob(
        [
          '\uFEFF陶仙居 · 现场自查　' +
            new Date().toLocaleString('zh-CN') +
            '\n仅供自查，未代替导师验收。\n\n' +
            content +
            '\n\n#18 现场听写记录\n' +
            speechCases.map((s, k) => s + '　' + voiceRecord(k)).join('\n'),
        ],
        { type: 'text/plain;charset=utf-8' },
      ),
    )
    a.download = '陶仙居-现场复核.txt'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  return (
    <div className="stage">
      <div className="s-heading">
        <h1>现场复核</h1>
        <button onClick={exportReview}>
          <Download />
          导出自查记录
        </button>
      </div>
      <div className="s-checkgrid">
        <aside className="s-list">
          {ids.map((id, k) => (
            <a
              key={id}
              className={n === id ? 'on' : ''}
              href={checkLink(id, t)}
            >
              <span>#{id}</span>
              <b>{titles[k]}</b>
              <small>
                {count(id)} / {rules[id].checks.length}
              </small>
            </a>
          ))}
          <p>
            T03 · 12 月 19 日 18:00 截止
            <br />
            每单演示 5 分钟，导师 10 分钟内可验。勾选仅作本机自查。
          </p>
        </aside>
        <section className="s-paper">
          <div className="s-heading">
            <div>
              <small>
                #{n}　/　{r.grade} 级　·　{r.score} 分　/　验收表满分 100
              </small>
              <h2>{r.title}</h2>
            </div>
            <a className="s-enter" href={run(i)}>
              进入演示 <ArrowUpRight />
            </a>
          </div>
          <nav className="s-tabs">
            {tabs.map((x, j) => (
              <a key={x} href={checkLink(n, j)} className={t === j ? 'on' : ''}>
                {x}
              </a>
            ))}
          </nav>
          {t === 0 && (
            <>
              <div className="s-red">
                <b>红线</b>　{r.red.replaceAll('\n', '。')}
                。触碰任一红线，本单记 0 分。
              </div>
              {r.checks.map(([check, v], k) => {
                const key = 'txj.check.' + n + '.' + k
                return (
                  <label key={key} className="s-item">
                    <input
                      type="checkbox"
                      checked={localStorage.getItem(key) === '1'}
                      onChange={(e) => {
                        localStorage.setItem(key, e.target.checked ? '1' : '0')
                        refresh()
                      }}
                    />
                    <span>
                      {check}
                      <small>{r.tips[k]}</small>
                    </span>
                    <b>{v} 分</b>
                  </label>
                )
              })}
              <details open>
                <summary>本地实测与限制</summary>
                <p>{r.tests}</p>
                <p>{r.limits}</p>
              </details>
              {n === '18' && (
                <details className="s-audit">
                  <summary>
                    现场十句语音核对表　·　正确{' '}
                    {
                      speechCases.filter((_, k) => voiceRecord(k) === '正确')
                        .length
                    }{' '}
                    / 10
                  </summary>
                  <p>
                    按初始菜单核对。修改过价格时以现场菜单为准。请在账本核对识别预览，再手动记录结果。
                  </p>
                  {speechCases.map((s, k) => (
                    <label key={s}>
                      {s}
                      <b>
                        {reference[k] > 0 ? '+' : ''}
                        {reference[k]} 元
                      </b>
                      <select
                        aria-label={s}
                        value={voiceRecord(k)}
                        onChange={(e) => {
                          localStorage.setItem('txj.voice.' + k, e.target.value)
                          refresh()
                        }}
                      >
                        {['未测', '正确', '有误'].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                </details>
              )}
              {n === '19' && (
                <details className="s-audit">
                  <summary>
                    复核 50 条模拟评价　·　
                    {ratings.filter((a) => a[1] === a[2]).length} 条分类相符
                  </summary>
                  <p>模拟样例原文　/　预设标签　/　本地规则分类结果</p>
                  {ratings.map(([s, x, y], k) => (
                    <div key={k}>
                      <span>
                        {k + 1}　{s}
                      </span>
                      <b>{x}</b>
                      <b>{y}</b>
                    </div>
                  ))}
                </details>
              )}
              <textarea
                aria-label="现场备注"
                value={memo}
                placeholder="记录现场结果或待补事项，保存在本机浏览器"
                onChange={(e) => {
                  write(e.target.value)
                  localStorage.setItem('txj.memo.' + n, e.target.value)
                }}
              />
            </>
          )}
          {t === 1 && (
            <>
              <p>点击任一张可放大，使用左右方向键切换。</p>
              <div className="s-shots">
                {r.names.map((title, k) => (
                  <button key={k} onClick={() => show(k)}>
                    <img src={url(k)} alt={title} />
                    <span>
                      0{k + 1}　{title}
                    </span>
                  </button>
                ))}
              </div>
              <dialog
                className="s-light"
                ref={modal}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight') show(shot + 1)
                  if (e.key === 'ArrowLeft') show(shot - 1)
                }}
              >
                <div className="s-heading">
                  <b>
                    {r.names[shot]}　{shot + 1} / 5
                  </b>
                  <div className="s-actions">
                    <button onClick={() => show(shot - 1)}>上一张</button>
                    <button onClick={() => show(shot + 1)}>下一张</button>
                    <a download href={url(shot)}>
                      <Download />
                      原图
                    </a>
                    <button
                      aria-label="关闭大图"
                      onClick={() => modal.current?.close()}
                    >
                      <X />
                    </button>
                  </div>
                </div>
                <img src={url(shot)} alt={r.names[shot]} />
              </dialog>
            </>
          )}
          {t === 2 && (
            <section className="s-doc">
              <div className="s-red">
                点击右上角「开始计时」，进入演示后倒计时继续。可随时回这里看讲稿。
              </div>
              {docs(r.speech)}
            </section>
          )}
          {t === 3 && (
            <section className="s-doc">
              <h3>手册要求</h3>
              <p>可运行链接或代码仓库、一页说明、五张截图。</p>
              <p style={{ whiteSpace: 'pre-line' }}>{r.deliver}</p>
              <div className="s-actions">
                <a className="s-enter" href={'/review/' + n + '.zip'} download>
                  <Download />
                  本题材料包
                </a>
                <a
                  href={base + '一页说明.pdf'}
                  target="_blank"
                  rel="noreferrer"
                >
                  一页 PDF <ArrowUpRight />
                </a>
                <a href={checkLink(n, 1)}>
                  <Images />
                  五张截图
                </a>
                <a download href={base + '五分钟演示稿.md'}>
                  演示稿
                </a>
                <a download href={base + '红线清单.md'}>
                  红线清单
                </a>
              </div>
              <p>
                本地入口　
                <a href={paths[i]} target="_blank" rel="noreferrer">
                  {location.origin + paths[i]}
                </a>
              </p>
              <p>
                材料包需搭配完整应用运行。上方地址仅在本机服务运行时有效，未公开部署或提交。
              </p>
              {n === '20' && (
                <div className="s-actions">
                  <a href={run(3)}>
                    查看全部可编辑源稿与六图文案 <ArrowUpRight />
                  </a>
                </div>
              )}
              {docs(r.safety)}
            </section>
          )}
        </section>
      </div>
    </div>
  )
}
export default function Suite() {
  const [view, set] = useState(route),
    [tick, update] = useState(0),
    [remaining, time] = useState(300),
    [end, until] = useState(0)
  const [active, activate] = useState(view.mode === 'run' ? view.i : -1)
  const { i, mode, t } = view,
    n = owner(i)
  useEffect(() => {
    const read = () => {
      const v = route()
      set(v)
      if (v.mode === 'run') activate(v.i)
      if (v.mode === 'home') activate(-1)
      scrollTo(0, 0)
    }
    window.addEventListener('hashchange', read)
    return () => window.removeEventListener('hashchange', read)
  }, [])
  useEffect(() => {
    if (!end) return
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      time(left)
      if (!left) until(0)
    }, 200)
    return () => clearInterval(timer)
  }, [end])
  return (
    <div className="suite">
      <div className="s-head">
        <div>
          <a href="#home" className="s-logo">
            <b>陶</b>
            <strong>
              陶仙居<span>智能掌柜</span>
            </strong>
          </a>
          <nav>
            <a className={mode === 'home' ? 'on' : ''} href="#home">
              <Store />
              掌柜首页
            </a>
            <a className={mode === 'check' ? 'on' : ''} href={checkLink(n)}>
              <ClipboardCheck />
              现场复核
            </a>
          </nav>
          {mode === 'home' ? (
            <span className="s-local">本机演示</span>
          ) : (
            <div className="s-timer">
              <button
                disabled={!remaining}
                aria-label={end ? '暂停计时' : '开始计时'}
                onClick={() => until(end ? 0 : Date.now() + remaining * 1000)}
              >
                {end ? <Pause /> : <Play />}
                {remaining ? fmt(remaining) : '时间到'}
                <span>
                  {end ? '暂停' : remaining === 300 ? '开始计时' : '继续'}
                </span>
              </button>
              <button
                aria-label="重置计时"
                onClick={() => {
                  until(0)
                  time(300)
                }}
              >
                <RotateCcw />
              </button>
            </div>
          )}
        </div>
      </div>
      {mode === 'home' && <Home />}
      {mode === 'check' && (
        <Review key={n} n={n} t={t} refresh={() => update(tick + 1)} />
      )}
      {active >= 0 && (
        <section className="s-run" hidden={mode !== 'run'}>
          <div>
            <a href="#home">
              <ArrowLeft />
              返回
            </a>
            <b>
              #{owner(active)}　{titles[active]}
            </b>
            <a href={checkLink(owner(active), 2)}>
              <Clock3 />
              看讲稿
            </a>
            <a href={paths[active]} target="_blank" rel="noreferrer">
              <Maximize2 />
              独立打开
            </a>
          </div>
          <iframe
            title="当前应用"
            key={active}
            src={paths[active]}
            allow="microphone; autoplay"
          />
        </section>
      )}
    </div>
  )
}
