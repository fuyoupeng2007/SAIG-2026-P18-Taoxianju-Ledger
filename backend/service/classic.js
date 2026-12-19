import { fork } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { check } from './store.js'
export function demoLauncher(root) {
  const directory = join(root, 'legacy', 'demo')
  const script = join(directory, 'portable.js')
  let own, loading
  const current = async () => {
    try {
      const r = await fetch('http://127.0.0.1:3006/app-info', {
        redirect: 'error',
        signal: AbortSignal.timeout(850),
      })
      const text = await r.text()
      if (text.length > 300 || r.status !== 200) return 'other'
      const data = JSON.parse(text)
      return data.app === 'txj-suite-v1' && !data.lan ? 'ok' : 'other'
    } catch (e) {
      return e.cause?.code === 'ECONNREFUSED' ? 'none' : 'other'
    }
  }
  async function start() {
    const state = await current()
    if (state === 'ok') return { available: true }
    check(state === 'none' && existsSync(script), 'SAMPLES', 409)
    if (!own) {
      const p = (own = fork(script, ['--headless'], {
        cwd: directory,
        windowsHide: true,
        silent: true,
        execArgv: [],
      }))
      p.once('error', () => {
        if (own === p) own = null
      })
      p.once('exit', () => {
        if (own === p) own = null
      })
      p.stderr.resume()
      p.stdout.resume()
    }
    for (let i = 0; i < 14; i++) {
      await pause(260)
      if ((await current()) === 'ok') return { available: true }
    }
    check(false, 'SAMPLES', 409)
  }
  return {
    start: () => loading ?? (loading = start().finally(() => (loading = null))),
    stop: () => {
      if (own?.connected) own.send('stop', () => {})
    },
  }
}
