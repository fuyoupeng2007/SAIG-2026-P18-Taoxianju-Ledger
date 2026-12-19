import { createRequire } from 'node:module'
import { join } from 'node:path'
import { readPcm } from '../recognize.js'
const [folder, runtime] = process.argv.slice(2)
const sherpa = createRequire(join(runtime, 'package.json'))('sherpa-onnx-node')
const model = new sherpa.OfflineRecognizer({
  featConfig: { sampleRate: 16000, featureDim: 80 },
  modelConfig: {
    paraformer: { model: join(folder, 'model.int8.onnx') },
    tokens: join(folder, 'tokens.txt'),
    numThreads: 3,
    provider: 'cpu',
    debug: 0,
  },
  decodingMethod: 'greedy_search',
})
process.on('message', (bytes) => {
  try {
    const { samples, rate } = readPcm(Buffer.from(bytes))
    let peak = 1
    for (const a of samples) peak = Math.max(peak, Math.abs(a))
    const gain = Math.min(8, 26000 / peak) / 32768
    const floats = Float32Array.from(samples, (n) => n * gain)
    const stream = model.createStream()
    stream.acceptWaveform({ sampleRate: rate, samples: floats })
    model.decode(stream)
    process.send({ text: model.getResult(stream).text })
  } catch {
    process.send({ error: true })
  }
})
process.on('disconnect', () => process.exit(0))
