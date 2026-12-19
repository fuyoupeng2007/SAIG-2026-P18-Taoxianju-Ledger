import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fork } from 'node:child_process'
import { readPcm, recognize } from '../recognize.js'
import { parseMany, segments } from './entry.js'
import { check } from './store.js'

import { normalizeSpeech } from '../../shared/normalize.js'
export { normalizeSpeech }
function validate(audio) {
  try {
    const { samples, rate } = readPcm(audio)
    if (rate !== 16000 || samples.length > 1440000 || samples.length < 4800) throw Error()
    let strong = 0
    for (const x of samples) if (Math.abs(x) > 120) strong++
    if (strong < 1200) check(false, 'QUIET', 422)
  } catch (e) {
    if (e.status) throw e
    check(false, 'VOICE', 422)
  }
}
export function speech(engine, runtime) {
  const folder = join(resolve(engine), 'asr')
  let proc,
    current,
    queue = [],
    timer,
    idle
  const present = () =>
    existsSync(join(folder, 'model.int8.onnx')) &&
    existsSync(join(folder, 'tokens.txt')) &&
    existsSync(join(runtime, 'node_modules', 'sherpa-onnx-node'))
  const stop = () => {
    if (proc) {
      const old = proc
      proc = undefined
      old.kill()
    }
    clearTimeout(timer)
    clearTimeout(idle)
    if (current) current.resolve('')
    for (const q of queue) q.resolve('')
    current = undefined
    queue = []
  }
  function next() {
    if (current) return
    if (!queue.length) {
      idle = setTimeout(stop, 600000)
      idle.unref()
      return
    }
    if (!proc) {
      const p = (proc = fork(new URL('./listen.js', import.meta.url), [folder, resolve(runtime)], {
        silent: true,
        serialization: 'advanced',
        windowsHide: true,
        execArgv: [],
      }))
      const fail = () => {
        if (proc === p) stop()
      }
      p.on('error', fail)
      p.on('exit', fail)
      p.stderr.resume()
      p.stdout.resume()
      p.on('message', (data) => {
        if (p !== proc || !current) return
        clearTimeout(timer)
        current.resolve(data.text || '')
        current = undefined
        next()
      })
    }
    current = queue.shift()
    timer = setTimeout(stop, 30000)
    proc.send(current.audio, (e) => {
      if (e) stop()
    })
  }
  const general = (audio) =>
    new Promise((resolve) => {
      if (!present()) return resolve('')
      check(queue.length < 3, 'BUSY', 429)
      clearTimeout(idle)
      queue.push({ audio, resolve })
      next()
    })
  let waiting = 0
  async function listen(audio, items, book = false) {
    validate(audio)
    check(waiting < 4, 'BUSY', 429)
    waiting++
    try {
      const [free, fixed] = await Promise.all([
        general(audio),
        book ? recognize(audio).catch(() => null) : null,
      ])
      const plain = normalizeSpeech(free)
      const ranking = [
        ...new Set([plain, fixed?.text, ...(fixed?.alternatives || [])].filter(Boolean)),
      ]
      const values = ranking.filter((t) => parseMany(t, items))
      // Windows uses a small fixed vocabulary. A valid open-vocabulary item that
      // it cannot express must not be coerced to the closest sounding ingredient.
      const open = book && parseMany(plain, items)
      const multi = book && segments(plain, items).length > 1
      const outside =
        open &&
        (open.length > 1 ||
          open[0].unit === '笔' ||
          items.some((d) => d.id > 15 && open[0].goods === d.name) ||
          (open[0].amount_cents < 0 &&
            !/^(面条|鸡蛋|牛肉|青菜|面粉|鱼籽|黄豆|猪肉|葱花|芝麻酱)$/.test(open[0].goods)))
      const top = book
        ? multi
          ? plain
          : !outside && fixed && !fixed.uncertain && values.includes(fixed.text)
            ? fixed.text
            : values[0] || plain
        : plain
      check(top && top.length <= (book ? 600 : 250), present() ? 'VOICE' : 'ENGINE', 422)
      return {
        text: top,
        alternatives: ranking.filter((t) => t !== top).slice(0, 3),
        uncertain: book
          ? !values.length ||
            new Set(values.map((x) => JSON.stringify(parseMany(x, items)))).size > 1 ||
            !fixed ||
            !plain
          : free !== plain,
        engine: free ? (fixed ? 'Paraformer + Windows 中文' : 'Paraformer 中文') : 'Windows 中文',
      }
    } finally {
      waiting--
    }
  }
  return { present, listen, stop }
}
