import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
export function makeEngine(folder, { timeout = 40000, idleMs = 900000 } = {}) {
  const root = resolve(folder),
    python = join(root, 'python', 'python.exe'),
    model = join(root, 'Qwen3-1.7B-Q8_0.gguf')
  const runner = fileURLToPath(new URL('./inference.py', import.meta.url))
  let proc,
    ready = false,
    active,
    timer,
    idle,
    problem,
    queue = []
  const present = () => existsSync(model) && existsSync(python)
  const status = () => ({
    name: 'Qwen3 · 1.7B',
    state: !present()
      ? 'missing'
      : !proc
        ? problem
          ? 'retry'
          : 'idle'
        : !ready
          ? 'starting'
          : active
            ? 'busy'
            : 'ready',
    waiting: queue.length,
  })
  function stop(msg = 'STOP') {
    const old = proc
    proc = undefined
    ready = false
    clearTimeout(idle)
    clearTimeout(timer)
    if (old) old.kill()
    if (active) active.fail(new Error(msg))
    active = undefined
    for (const job of queue) job.fail(new Error(msg))
    queue = []
    problem = !['IDLE', 'STOP'].includes(msg)
  }
  function next() {
    if (active) return
    if (!queue.length) {
      idle = setTimeout(() => stop('IDLE'), idleMs)
      idle.unref()
      return
    }
    if (!proc) {
      problem = false
      const p = (proc = spawn(python, ['-I', '-B', '-u', runner, model], {
        cwd: root,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'ignore'],
        env: {
          SystemRoot: process.env.SystemRoot,
          PATH: join(root, 'python') + ';' + process.env.SystemRoot + '\\System32',
          TEMP: process.env.TEMP,
          TMP: process.env.TMP,
        },
      }))
      const fail = () => {
        if (proc === p) stop('ENGINE')
      }
      timer = setTimeout(fail, timeout)
      p.on('error', fail)
      p.on('exit', fail)
      p.stdin.on('error', fail)
      createInterface({ input: p.stdout }).on('line', (line) => {
        if (p !== proc) return
        let data
        try {
          data = JSON.parse(line)
        } catch {
          return fail()
        }
        clearTimeout(timer)
        if (data.ready) ready = true
        else if (active) {
          if (data.error) active.fail(new Error(data.error))
          else active.done({ ...data, elapsed: Date.now() - active.start })
          active = undefined
        }
        next()
      })
      return
    }
    if (ready) {
      active = queue.shift()
      timer = setTimeout(() => stop('TIMEOUT'), timeout)
      proc.stdin.write(JSON.stringify(active.data) + '\n')
    }
  }
  function infer(data) {
    return new Promise((done, fail) => {
      if (!present()) return fail(new Error('MISSING'))
      if (queue.length >= 3) return fail(new Error('BUSY'))
      clearTimeout(idle)
      queue.push({ data, start: Date.now(), done, fail })
      next()
    })
  }
  return { infer, stop, status }
}
