import { useRef, useState } from 'react'
import { Bell, BellOff, Printer, ChefHat } from 'lucide-react'
import { yuan, stages } from '../../shared/menu.js'
import { useShop, api, speak, time, modeName, type Order } from './store'
import { Brand, Sheet } from './ui'
function ticketSound(ctx: AudioContext) {
  const tone = ctx.createOscillator(),
    vol = ctx.createGain()
  tone.frequency.value = 760
  tone.frequency.setValueAtTime(1030, ctx.currentTime + 0.14)
  vol.gain.value = 0.13
  vol.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45)
  tone.connect(vol).connect(ctx.destination)
  tone.start()
  tone.stop(ctx.currentTime + 0.46)
}
function Slip({ o }: { o: Order }) {
  return (
    <div className="slip">
      <div className="row">
        <h2>
          {o.table_no} 桌 · {modeName(o)}
        </h2>
        <b>#{o.id}</b>
      </div>
      <div className="row">
        <small>{time(o)}</small>
        <b>{stages[o.status]}</b>
      </div>
      <div className="dashed">
        {o.items.map((l, i) => (
          <div key={i}>
            <div className="row">
              <strong>
                {l.name} {l.spec === '标准' ? '' : l.spec}
              </strong>
              <b>×{l.quantity}</b>
            </div>
            {l.note && <em>{l.note}</em>}
          </div>
        ))}
      </div>
      <div className="row">
        <span>扫码至收单 {(o.elapsed_ms / 1000).toFixed(1)} 秒</span>
        <b>{yuan(o.total_cents)}</b>
      </div>
    </div>
  )
}
export default function Kitchen() {
  const audio = useRef<AudioContext | null>(null),
    [ring, enable] = useState(false),
    [history, show] = useState(false),
    [preview, print] = useState<Order>(),
    [error, report] = useState('')
  const { orders, online } = useShop('kitchen', (type, o) => {
    if (type === 'order_created' && ring && audio.current) {
      ticketSound(audio.current)
      speak(
        '新订单，' +
          o.table_no +
          '号桌，' +
          modeName(o) +
          '，' +
          o.items.map((l: any) => l.name + l.quantity + '份').join('，'),
      )
    }
  })
  const visible = orders.filter((o) => (o.status === 'completed') === history)
  async function advance(o: Order) {
    const keys = Object.keys(stages)
    try {
      await api('orders/' + o.id + '/status', 'PATCH', {
        status: keys[keys.indexOf(o.status) + 1],
      })
      report('')
    } catch {
      report('状态已变化，请核对当前小票。')
    }
  }
  return (
    <main className="workspace kitchen">
      <header className="row">
        <Brand online={online} />
        <button
          onClick={async () => {
            if (!ring) {
              try {
                audio.current ??= new AudioContext()
                await audio.current.resume()
                ticketSound(audio.current)
                if (!speak('播报已开启'))
                  report('暂无本机中文语音，将用提示音提醒。')
              } catch {
                report('此设备无法播报')
                return
              }
            } else window.speechSynthesis?.cancel()
            enable(!ring)
          }}
        >
          {ring ? <Bell /> : <BellOff />}
          {ring ? '关闭播报' : '开启播报'}
        </button>
      </header>
      <section className="khead row">
        <h1>后厨出单</h1>
        <button onClick={() => show(!history)}>
          {history ? '返回出餐' : '已完成'} ·{' '}
          {orders.filter((o) => o.status === 'completed').length}
        </button>
      </section>
      <div className="counts">
        {(['pending', 'preparing', 'ready'] as const).map((k) => (
          <div key={k}>
            {stages[k]} <b>{orders.filter((o) => o.status === k).length}</b>
          </div>
        ))}
      </div>
      {error && <p>{error}</p>}
      {!visible.length && (
        <div className="empty">
          <ChefHat />
          <h2>{history ? '暂无完成记录' : '等待新订单'}</h2>
          <p>
            {history
              ? '已完成的订单会保留在这里'
              : '顾客下单后，小票会自动出现在这里'}
          </p>
        </div>
      )}
      <section className="tickets">
        {(history ? visible : visible.reverse()).map((o) => (
          <article key={o.id} className={'ticket ' + o.status}>
            <Slip o={o} />
            <div className="flex gap-2 mt-4">
              <button aria-label="打印预览" onClick={() => print(o)}>
                <Printer />
                预览
              </button>
              {!history && (
                <button
                  disabled={!online}
                  className="primary grow"
                  onClick={() => advance(o)}
                >
                  {
                    {
                      pending: '接单制作',
                      preparing: '通知取餐',
                      ready: '完成订单',
                      completed: '',
                    }[o.status]
                  }
                </button>
              )}
            </div>
          </article>
        ))}
      </section>
      {preview && (
        <Sheet title="打印预览" close={() => print(undefined)}>
          <section className="paper">
            <h2>陶仙居 · 后厨联</h2>
            <Slip o={preview} />
          </section>
          <button className="primary w-full" onClick={() => window.print()}>
            打印小票
          </button>
        </Sheet>
      )}
    </main>
  )
}
