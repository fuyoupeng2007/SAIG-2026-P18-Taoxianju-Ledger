import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
export function Brand({ online }: { online?: boolean }) {
  return (
    <div className="brand flex items-center gap-2">
      <a href="/" target="_top" className="seal">
        陶
      </a>
      <div>
        <strong>陶仙居</strong>
        <small>鱼籽炸酱面</small>
      </div>
      {online !== undefined && (
        <span className={'live ' + (online ? '' : 'offline')}>
          {online ? '已连接' : '连接中'}
        </span>
      )}
    </div>
  )
}
export function Sheet({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <header className="row">
        <h2>{title}</h2>
        <button className="icon" aria-label="关闭" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  )
}
