import { Studio } from './Studio'
import { to, useShop } from './state'
export function Art() {
  const { info, menu } = useShop()
  const root = info.local ? '/review/studio20/' : '/api/manage/art/'
  return (
    <Studio
      url={(file) => root + file}
      back={() => to(info.role === 'owner' ? 'owner' : 'menu')}
      diff={menu.items.find((d) => d.id === 1)?.price_cents !== 1600}
    />
  )
}
