import { useState, useEffect, useRef } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  ArrowRight,
  Check,
  Clock3,
  Copy,
  ChevronRight,
  ChevronLeft,
  Download,
  FileDown,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  X,
  FolderDown,
  BookOpen,
} from 'lucide-react'
import notes from './notes.json'
import review from './studio-docs.json'
import './art.css'

const titles = [
  '鱼籽炸酱面',
  '一勺鱼籽',
  '酱在面底',
  '挑面有讲究',
  '配一杯豆浆',
  '这一碗怎么点',
  '鱼籽炸酱面',
  '趁热拌',
  '陶仙居菜单',
]
const shots = ['作品总览', '六图与文案', '门店海报', '试用菜单', '现场复核']
const tabs = ['作品总览', '小红书六图', '门店海报与菜单', '现场复核']
const social = [1, 2, 3, 4, 5, 6],
  prints = [7, 8, 9]
const pad = (n: number) => String(n).padStart(2, '0')
const draftKey = 'txj-20-drafts-v150'
function readNotes() {
  try {
    const a = JSON.parse(localStorage.getItem(draftKey) || 'null')
    if (Array.isArray(a) && a.length === notes.length && a.every((x) => typeof x === 'string'))
      return a as string[]
  } catch {}
  return notes.map((x) => x.text)
}
type Props = { url: (file: string) => string; back?: () => void; diff?: boolean; offline?: boolean }
export function Studio({ url, back, diff, offline }: Props) {
  const [section, show] = useState(0),
    [n, set] = useState(1),
    [zoom, expand] = useState(0)
  const [variant, pick] = useState(0),
    [drafts, edit] = useState(readNotes)
  const [notice, tell] = useState(''),
    [doc, read] = useState(0)
  const [seconds, tick] = useState(300),
    [running, play] = useState(false)
  const [chosen, mark] = useState<number[]>([])
  const draft = drafts[variant]
  const editor = useRef<HTMLTextAreaElement>(null),
    dialog = useRef<HTMLDialogElement>(null)
  const isPrint = n > 6
  const group = isPrint ? prints : social
  const kind = n === 9 ? 'A3 试用菜单' : isPrint ? 'A2 海报 0' + (n - 6) : '图 ' + pad(n) + ' / 06'
  const goto = (s: number, i = s === 2 ? 7 : 1) => {
    show(s)
    set(i)
    window.scrollTo(0, 0)
  }
  const move = (d: number) => set(group[(group.indexOf(n) + group.length + d) % group.length])
  const change = (s: string) => {
    const a = drafts.map((v, i) => (variant === i ? s : v))
    edit(a)
    try {
      localStorage.setItem(draftKey, JSON.stringify(a))
    } catch {
      tell('浏览器限制存储，请及时复制或下载文案。')
    }
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(draft)
      tell('已复制「' + notes[variant].title + '」')
    } catch {
      editor.current?.focus()
      editor.current?.select()
      tell('已选中文案，请按 Ctrl+C 或长按复制。')
    }
  }
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => tell(''), 2800)
      return () => clearTimeout(t)
    }
  }, [notice])
  useEffect(() => {
    if (!running) return
    const until = Date.now() + seconds * 1000
    const t = setInterval(() => {
      const v = Math.max(0, Math.ceil((until - Date.now()) / 1000))
      tick(v)
      if (!v) play(false)
    }, 250)
    return () => clearInterval(t)
  }, [running])
  useEffect(() => {
    if (zoom) {
      if (!dialog.current?.open) dialog.current?.showModal()
    } else dialog.current?.close()
  }, [zoom])
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement || e.altKey || e.metaKey || e.ctrlKey) return
      const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
      if (zoom && d) {
        expand(zoom > 9 ? 10 + ((zoom - 10 + 5 + d) % 5) : 1 + ((zoom - 1 + 9 + d) % 9))
        e.preventDefault()
      } else if (d && (section === 1 || section === 2)) {
        move(d)
        e.preventDefault()
      }
      if (!zoom && e.key === 'Escape') goto(0)
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  })
  const link = (file: string, label: string, name: string, primary = false) => (
    <a className={'sx-btn ' + (primary ? 'sx-solid' : '')} href={url(file)} download={name}>
      <Download />
      {label}
    </a>
  )
  const thumb = (i: number) => (
    <button
      key={i}
      className="sx-tile"
      onClick={() => goto(i <= 6 ? 1 : 2, i)}
      aria-label={'打开' + pad(i) + titles[i - 1]}
    >
      <img src={url('t' + i + '.png')} alt={titles[i - 1]} />
      <span>
        <em>{i < 7 ? pad(i) : 'A2'}</em>
        {i === 1 ? '封面' : titles[i - 1]}
        <ArrowUpRight />
      </span>
    </button>
  )
  const docs = Object.entries(review)
  return (
    <div className="sx">
      <header className="sx-head">
        <div className="sx-max sx-top">
          <button className="sx-brand" onClick={() => goto(0)} aria-label="陶仙居作品总览">
            <span>陶</span>陶仙居 <b>#20</b>
          </button>
          <nav aria-label="作品分类">
            {tabs.map((label, i) => (
              <button
                key={label}
                aria-current={section === i ? 'page' : undefined}
                onClick={() => goto(i)}
              >
                {label}
              </button>
            ))}
          </nav>
          {back ? (
            <button className="sx-back" onClick={back}>
              <ArrowLeft />
              返回店铺
            </button>
          ) : (
            <span className="sx-back">离线作品集</span>
          )}
        </div>
      </header>
      <main className="sx-max">
        {!section && (
          <>
            <div className="sx-intro">
              <div>
                <h1>
                  鱼籽炸酱面<span>门店图文</span>
                </h1>
                <p>点击图片查看大图、编辑配文或下载印刷稿。</p>
              </div>
              <div className="sx-actions">
                {offline ? (
                  <button className="sx-btn" onClick={() => goto(3)}>
                    <BookOpen />
                    演示与说明
                  </button>
                ) : (
                  link('all.zip', '下载全套', '陶仙居-20-作品及复核.zip', true)
                )}
                {link('source.zip', '源文件', '陶仙居-九份源文件.zip')}
              </div>
            </div>
            <div className="sx-over">
              <section className="sx-card">
                <div className="sx-title">
                  <h2>小红书图文</h2>
                  <button onClick={() => goto(1)}>
                    编辑 3 篇文案 <ArrowRight />
                  </button>
                </div>
                <div className="sx-tiles">{social.map(thumb)}</div>
              </section>
              <div className="sx-right">
                <section className="sx-card">
                  <div className="sx-title">
                    <h2>门店海报</h2>
                    <button onClick={() => goto(2)}>
                      查看印刷稿 <ArrowRight />
                    </button>
                  </div>
                  <div className="sx-posters">{prints.slice(0, 2).map(thumb)}</div>
                </section>
                <button
                  className="sx-card sx-menu"
                  onClick={() => goto(2, 9)}
                  aria-label="打开A3试用菜单"
                >
                  <img src={url('t9.png')} alt="陶仙居价目表" />
                  <div>
                    <small>新品菜单　 /　 A3 竖版</small>
                    <h2>陶仙居试用菜单</h2>
                    <p>24 道餐品 · 标准份价格</p>
                    <b>
                      查看菜单 <ArrowRight />
                    </b>
                  </div>
                </button>
              </div>
            </div>
            <button className="sx-review" onClick={() => goto(3)}>
              <BookOpen />
              现场复核 <span>5 张截图　/　5 分钟演示稿　/　印前核查</span>
              <ChevronRight />
            </button>
          </>
        )}
        {(section === 1 || section === 2) && (
          <>
            <div className="sx-line">
              <button onClick={() => goto(0)}>
                <ArrowLeft />
                作品总览
              </button>
              <span>/</span>
              {kind} · {titles[n - 1]}
            </div>
            <div className="sx-view">
              <section className="sx-card">
                <div className="sx-canvas">
                  <button className="sx-arrow" onClick={() => move(-1)} aria-label="上一张">
                    <ChevronLeft />
                  </button>
                  <button className="art-large" onClick={() => expand(n)} aria-label="放大当前图片">
                    <img key={n} src={url(n + '.png')} alt={titles[n - 1]} />
                    <Maximize2 />
                  </button>
                  <button className="sx-arrow" onClick={() => move(1)} aria-label="下一张">
                    <ChevronRight />
                  </button>
                </div>
                <div className="sx-strip">
                  {group.map((i) => (
                    <button
                      key={i}
                      aria-pressed={i === n}
                      aria-label={'查看第' + i + '张'}
                      onClick={() => set(i)}
                    >
                      <img src={url('t' + i + '.png')} alt={titles[i - 1]} />
                    </button>
                  ))}
                </div>
              </section>
              <section className="sx-card sx-tools">
                {isPrint ? (
                  <>
                    <h2>{n === 9 ? '陶仙居试用菜单' : '门店海报 · ' + titles[n - 1]}</h2>
                    <div className="sx-options">
                      {prints.map((i) => (
                        <button key={i} aria-pressed={i === n} onClick={() => set(i)}>
                          {i === 9 ? '试用菜单' : '海报 0' + (i - 6)}
                        </button>
                      ))}
                    </div>
                    <dl>
                      {[
                        ['净尺寸', n === 9 ? 'A3 · 297 × 420 mm' : 'A2 · 420 × 594 mm'],
                        ['出血', '四边各 3 mm'],
                        ['颜色', 'RGB · 未打样'],
                        ['源文件', 'SVG · 文字和图层可编辑'],
                      ].map(([a, b]) => (
                        <div key={a}>
                          <dt>{a}</dt>
                          <dd>{b}</dd>
                        </div>
                      ))}
                    </dl>
                    {n === 9 && (
                      <p>
                        试用价目表包含 24 道餐品，鱼籽炸酱面标准份 16 元。
                        {diff ? '现价与试用价不一致。' : ''}
                        印前请核对价格和供应，图片不会跟随后台自动改价。
                      </p>
                    )}
                    <div className="sx-actions">
                      <a className="sx-btn" href={url(n + '.pdf')} target="_blank" rel="noreferrer">
                        <ArrowUpRight />
                        预览 PDF
                      </a>
                      {link(n + '.pdf', '下载当前 PDF', titles[n - 1] + '.pdf', true)}
                    </div>
                  </>
                ) : (
                  <>
                    <h2>小红书发布文案</h2>
                    <div className="sx-options">
                      {notes.map((opt, i) => (
                        <button
                          key={opt.title}
                          aria-pressed={variant === i}
                          onClick={() => pick(i)}
                        >
                          {opt.title}
                        </button>
                      ))}
                    </div>
                    <textarea
                      ref={editor}
                      aria-label="小红书文案"
                      value={draft}
                      onChange={(e) => change(e.target.value)}
                    />
                    <div className="sx-meta">
                      {draft.length} 字符 · 本机草稿
                      <button
                        onClick={() => change(notes[variant].text)}
                        disabled={draft === notes[variant].text}
                      >
                        <RotateCcw />
                        还原本篇
                      </button>
                    </div>
                    <div className="sx-actions">
                      <button className="sx-btn sx-solid" onClick={copy}>
                        <Copy />
                        复制文案
                      </button>
                      <a
                        className="sx-btn"
                        href={
                          'data:text/plain;charset=utf-8,' + encodeURIComponent('\ufeff' + draft)
                        }
                        download={notes[variant].title + '.txt'}
                      >
                        <FileDown />
                        保存当前文案
                      </a>
                    </div>
                    {link('post.zip', '下载六图和三篇原文案', '陶仙居-六图和三篇文案.zip')}
                  </>
                )}
                <div className="sx-actions sx-foot">
                  {link(n + '.png', '下载当前 PNG', titles[n - 1] + '.png')}
                  {link(n + '.svg', '编辑源稿 SVG', titles[n - 1] + '.svg')}
                </div>
              </section>
            </div>
          </>
        )}
        {section === 3 && (
          <>
            <div className="sx-intro">
              <div>
                <h1>现场复核</h1>
                <p>查看原图、核对交付材料，或启动五分钟演示计时。</p>
              </div>
              <div className="sx-actions">
                <strong className="sx-clock">
                  <Clock3 />
                  {pad(Math.floor(seconds / 60))}:{pad(seconds % 60)}
                </strong>
                <button
                  className="sx-btn sx-solid"
                  onClick={() => {
                    if (!seconds) tick(300)
                    play(!running)
                  }}
                >
                  {running ? <Pause /> : <Play />}
                  {running ? '暂停计时' : '开始计时'}
                </button>
                <button
                  className="sx-btn"
                  aria-label="重置计时"
                  onClick={() => {
                    tick(300)
                    play(false)
                  }}
                >
                  <RotateCcw />
                </button>
              </div>
            </div>
            <section className="sx-card">
              <div className="sx-title">
                <h2>五张关键截图</h2>
                <span>点图放大</span>
              </div>
              <div className="sx-shots">
                {shots.map((label, i) => (
                  <button key={label} onClick={() => expand(i + 10)}>
                    <img src={url('s' + (i + 1) + '.png')} alt={label} />
                    {pad(i + 1)}　{label}
                  </button>
                ))}
              </div>
            </section>
            <div className="sx-view sx-bottom">
              <section className="sx-card sx-tools">
                <div className="sx-options">
                  {docs.map(([title], i) => (
                    <button key={title} aria-pressed={i === doc} onClick={() => read(i)}>
                      {title}
                    </button>
                  ))}
                </div>
                <div className="sx-doc">{docs[doc][1]}</div>
                {link('doc' + doc + '.md', '下载' + docs[doc][0], docs[doc][0] + '.md')}
              </section>
              <section className="sx-card sx-tools">
                <h2>交付自查　{chosen.length} / 5</h2>
                {[
                  '两张 A2 竖版海报与一张 A3 试用菜单',
                  '六张小红书配图与三篇文案',
                  '九份可编辑 SVG 源文件',
                  'AI 标识、素材与字体说明',
                  '五张截图及五分钟演示稿',
                ].map((label, i) => (
                  <label key={label} className="sx-row">
                    <input
                      type="checkbox"
                      checked={chosen.includes(i)}
                      onChange={() =>
                        mark(chosen.includes(i) ? chosen.filter((k) => k !== i) : [...chosen, i])
                      }
                    />
                    {label}
                  </label>
                ))}
                <p>勾选仅作本次自查，不会提交或发布。</p>
                {link('source.zip', '下载九幅可编辑源文件', '陶仙居源文件.zip')}
                {!offline && link('all.zip', '下载全套材料', '陶仙居-20-作品及复核.zip', true)}
              </section>
            </div>
          </>
        )}
        <footer>陶仙居 · #20　 /　 插画由 AI 生成　 ·　 印刷稿未实体打样</footer>
      </main>
      {notice && (
        <div className="sx-notice" role="status">
          {notice}
        </div>
      )}
      <dialog
        className="sx-zoom"
        ref={dialog}
        onCancel={() => expand(0)}
        onClick={(e) => {
          if (e.target === dialog.current) expand(0)
        }}
      >
        {zoom > 0 && (
          <>
            <div>
              <b>{zoom > 9 ? shots[zoom - 10] : titles[zoom - 1]}</b>
              <button aria-label="关闭大图" onClick={() => expand(0)}>
                <X />
              </button>
            </div>
            <img src={url(zoom > 9 ? 's' + (zoom - 9) + '.png' : zoom + '.png')} alt="放大预览" />
            <div>
              <button
                aria-label="上一幅"
                onClick={() =>
                  expand(zoom > 9 ? 10 + ((zoom - 10 + 4) % 5) : 1 + ((zoom - 1 + 8) % 9))
                }
              >
                <ChevronLeft />
              </button>
              {link(
                zoom > 9 ? 's' + (zoom - 9) + '.png' : zoom + '.png',
                '保存图片',
                (zoom > 9 ? shots[zoom - 10] : titles[zoom - 1]) + '.png',
              )}
              <button
                aria-label="下一幅"
                onClick={() => expand(zoom > 9 ? 10 + ((zoom - 10 + 1) % 5) : 1 + (zoom % 9))}
              >
                <ChevronRight />
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  )
}
