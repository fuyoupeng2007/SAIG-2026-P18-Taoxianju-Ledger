import { useEffect, useRef, useState } from 'react'
import { stages } from '../../shared/menu.js'
export type Dish = {
  photo?: number|null
  id: number
  name: string
  description: string
  price_cents: number
  category_id: number
  sold_out: boolean
  version: number
}
export type Menu = {
  items: Dish[]
  version: number
  categories: { id: number; name: string }[]
}
export type Line = {
  menu_item_id: number
  name: string
  spec: '小份' | '标准' | '大份'
  price_cents: number
  quantity: number
  note: string
}
export type Order = {
  id: number
  table_no: string
  mode: string
  created_at: number
  elapsed_ms: number
  items: Line[]
  total_cents: number
  status: keyof typeof stages
}
export type Result = {
  intent: string
  cards: Line[]
  reply: string
  version: number
}
export const modeName = (o: Order) => (o.mode === 'takeaway' ? '打包' : '堂食')
export const time = (o: Order) =>
  new Date(o.created_at).toLocaleTimeString('zh-CN', { hour12: false })
export async function api<T>(
  path: string,
  method = 'GET',
  data?: unknown,
): Promise<T> {
  const r = await fetch('/api/' + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  const body = await r.json()
  if (!r.ok) throw body
  return body
}
export function useShop(
  page: 'order' | 'admin' | 'kitchen',
  onEvent?: (type: string, data: any) => void,
) {
  const [menu, set] = useState<Menu>({ items: [], categories: [], version: 0 })
  const [orders, setOrders] = useState<Order[]>([])
  const [online, connect] = useState(false)
  const listener = useRef(onEvent)
  listener.current = onEvent
  const latest = useRef(0)
  function update(next: Menu) {
    if (next.version <= latest.current) return
    latest.current = next.version
    set(next)
    listener.current?.('menu_updated', next)
  }
  useEffect(() => {
    let socket: WebSocket,
      timeout: number,
      disposed = false,
      seq = 0
    function open() {
      const epoch = ++seq
      socket = new WebSocket((location.protocol==='https:'?'wss://':'ws://') + location.host + '/ws')
      const queue: MessageEvent[] = []
      let loading = true
      function receive(e: MessageEvent) {
        if (epoch !== seq || disposed) return
        if (loading) {
          queue.push(e)
          return
        }
        const { type, data } = JSON.parse(e.data)
        if (type === 'menu_updated') update(data)
        else {
          if (page !== 'order')
            setOrders((prev) =>
              [data, ...prev.filter((o) => o.id !== data.id)].sort(
                (a, b) => b.id - a.id,
              ),
            )
          listener.current?.(type, data)
        }
      }
      socket.onmessage = receive
      socket.onopen = async () => {
        try {
          const [fresh, history] = await Promise.all([
            page !== 'kitchen' ? api<Menu>('menu') : null,
            page !== 'order' ? api<Order[]>('orders') : null,
          ])
          if (disposed || epoch !== seq) return
          if (fresh) update(fresh)
          if (history) setOrders(history)
          loading = false
          queue.forEach(receive)
          connect(true)
          if (epoch > 1) listener.current?.('reconnected', null)
        } catch {
          socket.close()
        }
      }
      socket.onclose = () => {
        seq++
        connect(false)
        if (!disposed) timeout = window.setTimeout(open, 1200)
      }
    }
    open()
    return () => {
      disposed = true
      clearTimeout(timeout)
      socket.close()
    }
  }, [page])
  return { menu, orders, online, update }
}
export function speak(words: string) {
  if (!window.speechSynthesis) return false
  const voice = speechSynthesis
    .getVoices()
    .find((v) => v.localService && /^zh[-_]CN/i.test(v.lang))
  if (!voice) return false
  speechSynthesis.cancel()
  const line = new SpeechSynthesisUtterance(words)
  line.lang = 'zh-CN'
  line.voice = voice
  line.rate = 0.9
  speechSynthesis.speak(line)
  return true
}
