import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
export function wav(samples, rate = 16000) {
  const size = Math.floor((samples.length * 16000) / rate)
  const data = Buffer.alloc(44 + size * 2)
  data.write('RIFF')
  data.write('WAVEfmt ', 8)
  data.write('data', 36)
  for (const [offset, x] of [
    [4, data.length - 8],
    [16, 16],
    [20, 65537],
    [24, 16000],
    [28, 32000],
    [32, 1048578],
    [40, data.length - 44],
  ])
    data.writeUInt32LE(x, offset)
  for (let i = 0; i < size; i++) {
    const j = (i * rate) / 16000,
      k = Math.floor(j)
    const val =
      samples[k] + ((samples[k + 1] ?? samples[k]) - samples[k]) * (j - k)
    data.writeInt16LE(
      Math.max(-32768, Math.min(32767, Math.round(val))),
      44 + i * 2,
    )
  }
  return data
}
export function readPcm(b) {
  const d = b.indexOf('data', 36)
  const rate = b.readUInt32LE(24)
  if (
    b.toString('ascii', 0, 4) !== 'RIFF' ||
    b.toString('ascii', 8, 16) !== 'WAVEfmt ' ||
    b.readUInt32LE(20) !== 65537 ||
    b.readUInt16LE(34) !== 16 ||
    d < 36 ||
    d > 128 ||
    d + 8 + b.readUInt32LE(d + 4) !== b.length ||
    rate < 8000 ||
    rate > 48000
  )
    throw Error('VOICE')
  const a = b.subarray(d + 8)
  return {
    samples: new Int16Array(
      a.buffer.slice(a.byteOffset, a.byteOffset + a.length),
    ),
    rate,
  }
}
export async function recognize(audio) {
  const { rate, samples } = readPcm(audio)
  if (rate !== 16000 || samples.length > 16000 * 90) throw Error('VOICE')
  // Frame energy removes long leading and trailing silence without clipping consonants.
  let peak = 0,
    first = -1,
    last = -1
  const energy = []
  for (let i = 0; i < samples.length; i += 320) {
    let sum = 0
    for (const v of samples.subarray(i, i + 320)) {
      sum += v * v
      peak = Math.max(peak, Math.abs(v))
    }
    energy.push(Math.sqrt(sum / 320))
  }
  const gate = Math.max(65, peak * 0.014)
  for (let i = 0; i < energy.length; i++)
    if (energy[i] > gate) {
      if (first < 0) first = i
      last = i
    }
  if (first < 0 || last - first < 14) throw Error('QUIET')
  const segment = samples.subarray(
    Math.max(0, first * 320 - 4000),
    last * 320 + 5600,
  )
  const gain = Math.min(5, 24576 / peak)
  const clip = new Int16Array(segment.length + 5600)
  for (let i = 0; i < segment.length; i++)
    clip[i + 2400] = Math.round(segment[i] * gain)
  const payload = [16000, 15200, 16800]
    .map((r) => wav(clip, r).toString('base64'))
    .join('\n')
  const output = await new Promise((done, fail) => {
    const child = execFile(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-File',
        fileURLToPath(new URL('voice.ps1', import.meta.url)),
      ],
      { windowsHide: true, timeout: 25000, encoding: 'utf8' },
      (e, out) => (e ? fail(Error('ENGINE')) : done(out)),
    )
    child.stdin.on('error', () => {})
    child.stdin.end(payload + '\n')
  })
  const votes = new Map()
  for (const row of output.trim().split(/\r?\n/)) {
    const [text, c] = row.split('|')
    if (!text || !(Number(c) > 0)) continue
    const x = votes.get(text) ?? { text, hits: 0, score: 0 }
    x.hits++
    x.score += Number(c)
    votes.set(text, x)
  }
  const choices = [...votes.values()].sort(
    (a, b) => b.hits - a.hits || b.score - a.score,
  )
  if (!choices.length) throw Error('VOICE')
  const [best, ...rest] = choices
  return {
    text: best.text,
    alternatives: rest.map((x) => x.text),
    uncertain:
      best.hits < 2 || best.score / best.hits < 0.55 || rest.length > 0,
  }
}
