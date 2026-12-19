import { useEffect, useState } from 'react'
import { Desk, Metrics } from './Desk'
import { Sheet } from './ui'
import { api } from './store'
import { Star, Send, RotateCcw } from 'lucide-react'
type Row = {
  id: number
  stars: number
  manual: boolean
  sample: number
  sent_at: number
  content: string
  reply: string
  options: { reply: string; topic: string; label: string }[]
}
const mark = (stars: number) => '★'.repeat(stars) + '☆'.repeat(5 - stars)
import {ratingLabel as label, ratingGuide} from '../../shared/rating.js'
export default function Reviews() {
  const [rows, set] = useState<Row[]>([]),
    [filter, F] = useState('全部'),
    [id, I] = useState(0),
    [style, S] = useState(0),
    [input, X] = useState(''),
    [error, E] = useState(''),
    [read, R] = useState(false),
    [busy, B] = useState(false)
  const [edits, edit] = useState<Record<string, string>>({})
  useEffect(() => {
    api<Row[]>('feedback')
      .then(set)
      .catch(() => E('读取失败'))
  }, [])
  const list = rows.filter(
    (x) =>
      filter === '全部' ||
      filter === label(x.stars) ||
      (filter === '已发送' && x.sent_at),
  )
  const row = list.find((x) => x.id === id) || list[0],
    draft = row?.options[style],
    key = row?.id + '-' + style
  const reply = edits[key] ?? draft?.reply ?? ''
  const urgent = rows.filter((x) => !x.sent_at && x.stars <= 2)
  function choose(x: number) {
    I(x)
    S(0)
    E('')
  }
  function change(v?: string) {
    edit((old) => {
      const updated = { ...old }
      if (v === undefined) delete updated[key]
      else updated[key] = v
      return updated
    })
  }
  async function save(
    action: 'send' | 'import' | 'rate',
    stars?: number | null,
  ) {
    if (busy) return
    B(true)
    E('')
    try {
      if (action === 'rate') {
        const result = await api<Row[]>(
          'feedback/' + row.id + '/stars',
          'PATCH',
          { stars },
        )
        set(result)
        const updated = result.find((x) => x.id === row.id)!
        if (filter !== '全部' && filter !== label(updated.stars)) F('全部')
        I(row.id)
      } else if (action === 'send') {
        const result = await api<Row[]>(
          'feedback/' + row.id + '/confirm',
          'POST',
          { style, confirmed: true, reply: reply.trim() },
        )
        set(result)
        choose(row.id)
        change()
      } else {
        const result = await api<Row[]>('feedback', 'POST', {
          lines: input
            .split('\n')
            .map((x) => x.trim())
            .filter(Boolean),
        })
        set(result)
        choose(result[0].id)
        F('全部')
        X('')
        R(false)
      }
    } catch (e: any) {
      E(
        (
          {
            PRIVACY: '请去掉联系方式、地址、订单号或违规宣传内容。',
            UNSAFE: '请勿引导好评、删评或返现。',
            SENT: '这条回复已发送，请刷新查看。',
            INVALID_REPLY: '请填写 1 至 300 字回复。',
          } as Record<string, string>
        )[e.code] || '请核对文本或刷新后重试。',
      )
    } finally {
      B(false)
    }
  }
  return (
    <Desk
      no="19"
      title="评价回信台"
      sub="直接修改回复，点发送即存入本机模拟发件箱，不连接外卖平台。"
      action={
        <button
          disabled={busy}
          className="primary"
          onClick={() => {
            R(true)
            E('')
          }}
        >
          读入评价
        </button>
      }
    >
      <Metrics
        items={[
          ['全部评价', rows.length],
          ...['好评', '中评', '差评'].map(
            (l) =>
              [l, rows.filter((x) => label(x.stars) === l).length] as [
                string,
                number,
              ],
          ),
        ]}
      />
      {urgent.length > 0 && (
        <div className="warn row" role="alert">
          <strong>
            有 {urgent.length} 条差评待处理　·　近期问题　
            {urgent[0].options[0].topic}
          </strong>
          <button
            disabled={busy}
            onClick={() => {
              F('差评')
              choose(urgent[0].id)
            }}
          >
            优先处理
          </button>
        </div>
      )}
      <div className="strip">
        {['全部', '差评', '中评', '好评', '已发送'].map((x) => (
          <button
            key={x}
            disabled={busy}
            aria-pressed={x === filter}
            onClick={() => {
              F(x)
              choose(0)
            }}
          >
            {x}
          </button>
        ))}
      </div>
      <div className="cols">
        <section
          className="panel"
          style={{ maxHeight: 'min(570px,60vh)', overflow: 'auto' }}
        >
          <h2>收件箱 · {list.length}</h2>
          {list.map((x) => (
            <button
              key={x.id}
              disabled={busy}
              className="clean mb-2"
              style={{ background: row?.id === x.id ? '#ffebca' : '' }}
              onClick={() => choose(x.id)}
            >
              <span>
                <small>
                  {x.sample ? '模拟' : '导入'} #{x.id}　
                  <span
                    style={{ color: '#a05700', letterSpacing: 1, fontSize: 16 }}
                  >
                    {mark(x.stars)}
                  </span>
                  　{label(x.stars)} · {x.options[0].topic}　
                  {x.sent_at
                    ? '已发送'
                    : edits[x.id + '-0'] !== undefined ||
                        edits[x.id + '-1'] !== undefined
                      ? '已编辑'
                      : '待回复'}
                </small>
                <br />
                {x.content}
              </span>
            </button>
          ))}
          {!list.length && <p>这一组还没有评价。</p>}
        </section>
        {row && (
          <section className="panel">
            <h2>
              {draft.label} · {draft.topic}
            </h2>
            <div
              role="group"
              aria-label="店内星级"
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
              }}
            >
              {[1, 2, 3, 4, 5].map((v) => (
                <button
                  key={v}
                  className="icon"
                  style={{
                    color: v <= row.stars ? '#c67b07' : '#a29782',
                    fontSize: 24,
                    minWidth: 38,
                    opacity: 1,
                  }}
                  aria-label={v + ' 星'}
                  aria-pressed={v === row.stars}
                  disabled={busy || !!row.sent_at}
                  onClick={() => save('rate', v)}
                >
                  <Star fill={v <= row.stars ? 'currentColor' : 'none'} />
                </button>
              ))}
              <strong className="ml-2">{row.stars} / 5</strong>
              {row.manual && !row.sent_at && (
                <button
                  disabled={busy}
                  className="link ml-2"
                  onClick={() => save('rate', null)}
                >
                  恢复推断
                </button>
              )}
            </div>
            <small>
              {row.manual ? '手动标注' : '按文字推断'}，仅用于店内分类。{ratingGuide}
            </small>
            <div className="hint">{row.content}</div>
            {row.sent_at ? (
              <>
                <h3>已发送 · 仅本机模拟发件箱</h3>
                <p>{row.reply}</p>
                <small>{new Date(row.sent_at).toLocaleString()}</small>
              </>
            ) : (
              <>
                <div className="row">
                  <h3>掌柜回复草稿</h3>
                  <button
                    className="link"
                    disabled={busy || edits[key] === undefined}
                    onClick={() => change()}
                  >
                    <RotateCcw />
                    恢复原稿
                  </button>
                </div>
                <div className="strip">
                  {['简明', '店主署名'].map((x, i) => (
                    <button
                      key={x}
                      disabled={busy}
                      aria-pressed={style === i}
                      onClick={() => {
                        S(i)
                        E('')
                      }}
                    >
                      {x}
                    </button>
                  ))}
                </div>
                <textarea
                  aria-label="回复草稿"
                  maxLength={300}
                  disabled={busy}
                  value={reply}
                  onChange={(e) => {
                    change(e.target.value)
                    E('')
                  }}
                />
                <div className="row">
                  <small>请勿写入顾客隐私或引导好评。</small>
                  <small>{reply.length} / 300</small>
                </div>
                {error && !read && (
                  <p className="warn" role="status">
                    {error}
                  </p>
                )}
                <button
                  className="green w-full mt-4"
                  disabled={busy || !reply.trim()}
                  onClick={() => save('send')}
                >
                  <Send />
                  发送回复
                </button>
              </>
            )}
          </section>
        )}
      </div>
      {error && !row && !read && <p className="warn">{error}</p>}
      {read && (
        <Sheet
          title="批量读入评价"
          close={() => {
            R(false)
            E('')
          }}
        >
          <p>每行一条，请先移除个人信息。仅限模拟或已获授权并脱敏的评价。</p>
          <textarea
            value={input}
            aria-label="评价原文"
            onChange={(e) => X(e.target.value)}
          />
          {error && <p className="warn">{error}</p>}
          <button
            disabled={busy || !input.trim()}
            className="primary"
            onClick={() => save('import')}
          >
            分类并提醒
          </button>
        </Sheet>
      )}
    </Desk>
  )
}
