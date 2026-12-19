import { useEffect, useRef, useState } from 'react'
import { Mic, Square, X } from 'lucide-react'
const processor = `class VoiceIn extends AudioWorkletProcessor{
 process(inputs){
  const input=inputs[0]?.[0]
  if(input)this.port.postMessage(input)
  return true
 }
}
registerProcessor('voice-in',VoiceIn)`
function encode(chunks: Int16Array[], length: number) {
  const buf = new ArrayBuffer(44 + length * 2),
    v = new DataView(buf)
  for (const [k, s] of [
    [0, 'RIFF'],
    [8, 'WAVEfmt '],
    [36, 'data'],
  ] as const)
    for (let i = 0; i < s.length; i++) v.setUint8(k + i, s.charCodeAt(i))
  for (const [k, x] of [
    [4, buf.byteLength - 8],
    [16, 16],
    [20, 65537],
    [24, 16000],
    [28, 32000],
    [32, 1048578],
    [40, buf.byteLength - 44],
  ])
    v.setUint32(k, x, true)
  const data = new Int16Array(buf, 44)
  let cursor = 0
  for (const piece of chunks) {
    data.set(piece, cursor)
    cursor += piece.length
  }
  const bytes = new Uint8Array(buf)
  let s = ''
  for (let k = 0; k < bytes.length; k += 8192)
    s += String.fromCharCode(...bytes.subarray(k, k + 8192))
  return btoa(s)
}
type Session = {
  stream?: MediaStream
  ctx?: AudioContext
  node?: AudioWorkletNode
  timer?: number
  length: number
  chunks: Int16Array[]
}
type Props = {
  busy: boolean
  onLock: (x: boolean) => void
  onAudio: (s: string) => void
  message: (s: string) => void
}
function release(s: Session) {
  clearInterval(s.timer)
  if (s.node) {
    s.node.port.onmessage = null
    s.node.disconnect()
    s.node.port.close()
  }
  s.stream?.getTracks().forEach((t) => t.stop())
  void s.ctx?.close().catch(() => {})
}
export default function Recorder({ busy, onLock, onAudio, message }: Props) {
  const current = useRef<Session | null>(null),
    [mode, set] = useState<'idle' | 'waiting' | 'recording'>('idle')
  const [seconds, clock] = useState(0),
    [level, meter] = useState(0)
  function end(save: boolean) {
    const s = current.current
    if (!s) return
    current.current = null
    release(s)
    onLock(false)
    set('idle')
    if (!save) {
      message('录音已取消，未提交。')
      return
    }
    if (s.length < 4800) {
      message('录音太短，请重新说一笔。')
      return
    }
    if (s.length > 1440000) {
      message('这段录音超过 90 秒，请分笔重录。')
      return
    }
    onAudio(encode(s.chunks, s.length))
  }
  useEffect(() => {
    function abort() {
      end(false)
    }
    function hidden() {
      if (document.hidden) abort()
    }
    window.addEventListener('pagehide', abort)
    document.addEventListener('visibilitychange', hidden)
    const parentView = window.parent === window ? null : window.parent
    const route = () => {
      if (
        parentView?.location.hash.split('/')[1] !== '18' ||
        !parentView.location.hash.startsWith('#run/')
      )
        abort()
    }
    parentView?.addEventListener('hashchange', route)
    return () => {
      window.removeEventListener('pagehide', abort)
      document.removeEventListener('visibilitychange', hidden)
      parentView?.removeEventListener('hashchange', route)
      if (current.current) {
        release(current.current)
        current.current = null
        onLock(false)
      }
    }
  }, [])
  async function begin() {
    if (busy || current.current) return
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) {
      message('请在本机 127.0.0.1 使用 Chrome 或 Edge 录音。')
      return
    }
    const s: Session = { chunks: [], length: 0 }
    current.current = s
    set('waiting')
    onLock(true)
    message('')
    clock(0)
    meter(0)
    try {
      const ctx = (s.ctx = new AudioContext({ sampleRate: 16000 }))
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          noiseSuppression: true,
          echoCancellation: true,
          autoGainControl: true,
        },
      })
      if (current.current !== s) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      s.stream = stream
      const path = URL.createObjectURL(
        new Blob([processor], { type: 'text/javascript' }),
      )
      try {
        await ctx.audioWorklet.addModule(path)
      } finally {
        URL.revokeObjectURL(path)
      }
      if (current.current !== s) return
      await ctx.resume()
      if (current.current !== s) return
      const source = ctx.createMediaStreamSource(stream)
      const node = (s.node = new AudioWorkletNode(ctx, 'voice-in'))
      let peak = 0
      node.port.onmessage = (e: MessageEvent<Float32Array>) => {
        if (s.length > 1440000 || current.current !== s) return
        const pcm = new Int16Array(e.data.length)
        for (let i = 0; i < pcm.length; i++) {
          const v = Math.max(-1, Math.min(1, e.data[i]))
          peak = Math.max(peak, Math.abs(v))
          pcm[i] = Math.round(32767 * v)
        }
        s.chunks.push(pcm)
        s.length += pcm.length
      }
      source.connect(node)
      node.connect(ctx.destination)
      stream.getAudioTracks()[0].onended = () => {
        if (current.current === s) {
          end(false)
          message('麦克风已断开，未提交录音。')
        }
      }
      const start = performance.now()
      s.timer = window.setInterval(() => {
        clock(Math.floor((performance.now() - start) / 1000))
        meter(Math.min(100, Math.sqrt(peak) * 140))
        peak = 0
      }, 100)
      set('recording')
    } catch (e: any) {
      if (current.current !== s) return
      end(false)
      message(
        e.name === 'NotAllowedError'
          ? '未获麦克风权限，请允许录音后重试，或使用文字。'
          : '麦克风不可用，请检查设备或改用文字。',
      )
    }
  }
  return (
    <div
      className="hint"
      style={{ background: mode === 'recording' ? '#ffe7da' : '#edf2e8' }}
    >
      <div className="row">
        {mode === 'idle' ? (
          <button disabled={busy} className="green" onClick={begin}>
            <Mic />
            开始录音
          </button>
        ) : mode === 'waiting' ? (
          <b>正在连接麦克风…</b>
        ) : (
          <button className="primary" onClick={() => end(true)}>
            <Square />
            结束录音
          </button>
        )}
        {mode === 'recording' && (
          <strong role="timer" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {String(Math.floor(seconds / 60)).padStart(2, '0')}:
            {String(seconds % 60).padStart(2, '0')}
          </strong>
        )}
        {mode !== 'idle' && (
          <button onClick={() => end(false)}>
            <X />
            取消
          </button>
        )}
      </div>
      {mode === 'recording' ? (
        <>
          <div
            style={{
              background: '#f4c7ae',
              height: 7,
              borderRadius: 6,
              margin: '12px 0',
            }}
          >
            <div
              style={{
                width: level + '%',
                background: '#147054',
                height: 7,
                borderRadius: 6,
              }}
            />
          </div>
          <small>
            {seconds >= 90
              ? '超过单笔识别上限，请取消后分笔重录。'
              : seconds >= 75
                ? '接近 90 秒识别上限，请尽快结束。'
                : '正在录音，说完请点「结束录音」。'}
          </small>
        </>
      ) : (
        <small>手动开始和结束，单笔支持 90 秒。离开录音页面将取消。</small>
      )}
    </div>
  )
}
