import { useState } from 'react'
import { yuan } from './menu.js'
import './reports.css'

export function Totals({ row: r }) {
  return (
    <div className="figures">
      {[
        ['收入', r.income],
        ['支出', r.cost],
        ['退款', r.refund],
        ['净额', r.net],
      ].map(([k, n]) => (
        <span key={k}>
          {k}{' '}
          <b>
            {n < 0 ? '−' : ''}
            {yuan(Math.abs(n))}
          </b>
        </span>
      ))}
      <span>
        出碗 <b>{r.bowls}</b>
      </span>
    </div>
  )
}
export function Weeks({ report: r, select }) {
  return (
    <div className="report-list">
      <p>
        {r.from} 至 {r.to} · 近 30 天，按周一至周日分组，首尾仅计区间内日期。
      </p>
      <Totals row={r} />
      {[...r.weeks].reverse().map((w) => (
        <details key={w.from}>
          <summary>
            {w.from.slice(5)} 至 {w.to.slice(5)} · 展开每日明细
            <Totals row={w} />
          </summary>
          {w.rows.map((d) => (
            <button className="day-link" key={d.day} onClick={() => select(d.day)}>
              {d.day} · 查看流水 →<Totals row={d} />
            </button>
          ))}
        </details>
      ))}
    </div>
  )
}
export function Draft({ rows }) {
  return (
    <div className="report-list">
      <b>待核对 · {rows.length} 笔</b>
      {rows.map((x, i) => (
        <div className="report-line" key={i}>
          <span>
            {x.goods} × {x.quantity}
            {x.unit}
          </span>
          <b>
            {x.amount_cents < 0 ? '支出' : '收入'} {yuan(Math.abs(x.amount_cents))}
          </b>
        </div>
      ))}
      <p className="receipt-note">
        收入 {yuan(rows.reduce((n, x) => n + Math.max(x.amount_cents, 0), 0))} · 支出{' '}
        {yuan(rows.reduce((n, x) => n + Math.max(-x.amount_cents, 0), 0))}
      </p>
      <small>确认后计入今日日报。点单已收款的不用再记。</small>
    </div>
  )
}
export function Plan({ plan: p }) {
  const [message, set] = useState('')
  const [stock, setStock] = useState('')
  const onHand = Math.max(0, Number(stock) || 0)
  const needed = Number(Math.max(0, p.flour / 500 - onHand).toFixed(3))
  const list = [
    p.day + ' ' + p.weather + ' · 采购参考（仅面条扣现货）',
    ...p.materials
      .filter((m) => m.amount)
      .map(
        (m) =>
          m.group +
          ' · ' +
          m.name +
          ' ' +
          (m.name === '面条'
            ? needed + '斤（可用 ' + onHand + '斤）'
            : m.amount + m.unit + ' ' + yuan(m.cost)),
      ),
    '全部用料参考成本（扣库存前）' + yuan(p.cost),
    p.rhythm,
  ].join('\n')
  async function copy() {
    try {
      await navigator.clipboard.writeText(list)
      set('已复制采购单')
    } catch {
      const box = document.createElement('textarea')
      box.value = list
      document.body.appendChild(box)
      box.select()
      try {
        set(document.execCommand('copy') ? '已复制采购单' : list)
      } catch {
        set(list)
      } finally {
        box.remove()
      }
    }
  }
  return (
    <div className="report-list">
      <div className="why-plan">
        <small>
          {p.demo ? '含试用销量 · ' : ''}
          {p.day} · {p.weather} · 采购前请扣除余料
        </small>
        <h3>
          预计 {p.bowls} 碗 · 原料约 {yuan(p.cost)}
        </h3>
        <div className="plan-days" aria-label="最近七天主食销量">
          {p.series.map((d) => (
            <div key={d.day}>
              <b>{d.recorded ? d.bowls : '—'}</b>
              <span
                style={{
                  height: Math.max(
                    2,
                    (48 * d.bowls) / Math.max(1, ...p.series.map((x) => x.bowls)),
                  ),
                }}
              />
              <small>{d.day.slice(5).replace('-', '/')}</small>
            </div>
          ))}
        </div>
        <b>为什么备这些</b>
        <p>{p.logic}</p>
        <b>面条要备多少</b>
        <p>
          {p.noodles} 碗面 × 150 克 = {p.flour} 克（{Number((p.flour / 500).toFixed(2))}{' '}
          斤）。按成品面条估算，馄饨另算。干面粉用量需按门店实际出面率换算。
        </p>
        <p>
          鱼籽面 {p.roe} 碗 × 20 克 = {p.spawn} 克鱼籽，另加的配料见采购单。
        </p>
        <b>分批做，减少剩料</b>
        <p>{p.rhythm}</p>
        <label>
          现有可用面条（斤）
          <input
            className="stock-on-hand"
            type="number"
            min="0"
            step="0.1"
            placeholder="0"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
          />
        </label>
        <p>
          <b>还需备面条 {needed} 斤</b> · 按预计用量扣去现货，不足再补。
        </p>
      </div>
      <details>
        <summary>各菜预计销量 · 当天 / 近七日 / 明日</summary>
        {p.dishes.map((x) => (
          <div key={x.name} className="report-line">
            <span>
              {x.name} · 当天 {x.today} 份
            </span>
            <b>
              近七日 {x.units} → 预计 {x.expected} 份
            </b>
            <small>
              {x.units} ÷ {p.days} 天 × {(p.factor + x.delta) / 100} × {p.dayFactor / 100} ={' '}
              {x.exact.toFixed(2)} 份{x.delta ? '（已计冷热修正）' : ''}
            </small>
          </div>
        ))}
      </details>

      <p>{p.assumption}</p>
      <button className="copy-plan" onClick={copy}>
        复制采购单
      </button>
      {message && <p style={{ whiteSpace: 'pre-line' }}>{message}</p>}
      {['主食', '肉蛋', '蔬菜', '酱料饮品'].map((g) => (
        <div key={g}>
          <h3>{g}</h3>
          {p.materials
            .filter((m) => m.group === g)
            .map((m) => (
              <details key={m.name}>
                <summary>
                  {m.name} · {m.amount} {m.unit} · {yuan(m.cost)}
                </summary>
                <small>
                  份数 × 每份用量（{m.unit}） · {m.reason}
                </small>
              </details>
            ))}
        </div>
      ))}
    </div>
  )
}
