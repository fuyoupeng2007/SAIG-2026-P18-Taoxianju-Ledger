import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const model = 'gpt-6.3-astra'
export async function withSubscription(directory, use) {
  const cwd = resolve(directory, 'isolated')
  mkdirSync(cwd, { recursive: true })
  const env = { ...process.env }
  for (const k of Object.keys(env))
    if (/^(OPENAI_|CODEX_API_|AZURE_OPENAI|CODEX_THREAD|CODEX_INTERNAL)/i.test(k)) delete env[k]
  const child = spawn(
    'codex.exe',
    [
      'app-server',
      '--stdio',
      '--log-dir',
      cwd,
      '-c',
      'forced_login_method="chatgpt"',
      '-c',
      'model_provider="openai"',
    ],
    { cwd, env, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] },
  )
  let seq = 0,
    finish
  const requests = new Map()
  const stop = () => {
    for (const entry of requests.values()) entry.reject(Error('offline'))
    requests.clear()
    finish?.reject(Error('offline'))
  }
  child.on('error', stop)
  child.stdin.on('error', stop)
  child.on('close', stop)
  const stream = createInterface({ input: child.stdout })
  const send = (value) => child.stdin.write(JSON.stringify(value) + '\n')
  const rpc = (method, params) =>
    new Promise((accept, reject) => {
      const id = ++seq
      requests.set(id, { accept, reject })
      send({ method, id, params })
    })
  stream.on('line', (line) => {
    let p
    try {
      p = JSON.parse(line)
    } catch {
      return
    }
    if (p.id != null && p.method) {
      send({ id: p.id, error: { code: -32601, message: 'Unavailable' } })
      return
    }
    if (p.id != null) {
      const req = requests.get(p.id)
      if (req) {
        requests.delete(p.id)
        if (p.error) req.reject(Error('rpc:' + p.error.code))
        else req.accept(p.result)
      }
    } else if (finish && p.params?.threadId === finish.thread) {
      if (p.method === 'item/completed' && p.params.item.type === 'agentMessage')
        finish.text = p.params.item.text
      if (p.method === 'turn/completed') {
        if (p.params.turn.status === 'completed' && finish.text) finish.accept(finish.text)
        else finish.reject(Error('no answer'))
      }
    }
  })
  const timeout = setTimeout(() => {
    stop()
    child.kill()
  }, 30000)
  try {
    await rpc('initialize', {
      clientInfo: { name: 'txj_shop', title: 'Shop', version: '1.3.1' },
      capabilities: { experimentalApi: true },
    })
    send({ method: 'initialized', params: {} })
    const { account } = await rpc('account/read', { refreshToken: false })
    if (account?.type !== 'chatgpt') throw Error('subscription')
    const limits = await rpc('account/rateLimits/read', {})
    const models = await rpc('model/list', { limit: 100 })
    return await use({
      limits,
      plan: account.planType,
      available: models.data.some((m) => m.model === model),
      rpc,
      model,
      cwd,
      wait: (thread) =>
        new Promise((accept, reject) => {
          finish = { thread, accept, reject }
        }),
    })
  } finally {
    clearTimeout(timeout)
    stream.close()
    child.stdin.end()
    child.kill()
  }
}
export function includedOnly({ limits, plan, available }) {
  const r = limits?.rateLimits
  return (
    available &&
    ['prolite', 'pro', 'plus'].includes(plan) &&
    limits.ordinaryUsageAllowed === true &&
    r?.credits?.hasCredits === false &&
    r.credits.unlimited === false &&
    r.spendControlReached === false &&
    !r.individualLimit &&
    !r.rateLimitReachedType &&
    r.primary?.usedPercent < 90 &&
    (!r.secondary || r.secondary.usedPercent < 90)
  )
}
// Only a fixed business vocabulary and computed, anonymous counts can leave the store.
export function briefing(q, p, d) {
  const words = q.match(
    /为什么|怎样|如何|怎么|减少|控制|节省|详细|解释|不够|太多|少点|优化|改善|提升|提高|增加|降低|提前|分批|分段|浪费|损耗|备料|备货|进货|采购|面条|面粉|鱼籽|库存|原料|成本|赚钱|利润|净额|亏损|支出|收入|营业额|销量|卖出|卖了|卖得|定价|价格|搭配|套餐|天气|下雨|下雪|周末|明天|今天|早上|中午|午市|晚上|晚市|客流|客单价|回头客|复购|招牌|差评|好评|评价|建议|策略|经营|生意|活动|推广|服务|排队|出餐|外卖|打包|门店|面馆|小店|顾客|宣传|菜单|促销|员工|排班|打折|打烊|注意|重点|推荐|计划|多少|分析|对比|调整|明日|物料|订单|预测|风险|原因/g,
  )
  if (!words?.length) return null
  return {
    问题关键词: words.slice(0, 16),
    今日收入元: d.income / 100,
    支出元: d.cost / 100,
    退款元: d.refund / 100,
    净额元: d.net / 100,
    今日主食碗数: d.bowls,
    近七日合计碗数: p.total,
    销售日: p.days,
    明日假定天气: p.weather,
    天气系数: p.factor / 100,
    日期系数: p.dayFactor / 100,
    明日主食碗数: p.bowls,
    面条克数: p.flour,
    鱼籽面碗数: p.roe,
    原料参考成本元: p.cost / 100,
    含模拟数据: !!p.demo,
  }
}
let pending = false
export async function advice(directory, brief) {
  if (pending || !brief) throw Error('busy')
  pending = true
  try {
    return await withSubscription(directory, async (ctx) => {
      if (!includedOnly(ctx)) throw Error('limit')
      const { rpc, model, cwd } = ctx
      const th = await rpc('thread/start', {
        cwd,
        model,
        modelProvider: 'openai',
        ephemeral: true,
        isolatedDynamicTools: true,
        baseInstructions: '你是餐饮经营分析助手，仅根据所提供的匿名摘要用中文答复。',
        developerInstructions: '只提供解释和建议，不使用任何工具，不执行操作。',
        dynamicTools: [],
        environments: [],
        approvalPolicy: 'never',
        sandbox: 'read-only',
        allowProviderModelFallback: false,
        serviceTier: null,
        config: { web_search: 'disabled', model_reasoning_effort: 'high' },
      })
      if (
        !th.isolatedDynamicTools ||
        th.model !== model ||
        th.modelProvider !== 'openai' ||
        (th.serviceTier && th.serviceTier !== 'default')
      )
        throw Error('isolation')
      const prompt =
        '你是小面馆店长的经营助手。请按问题关键词解释经营数据并给出今天能做的具体步骤，简体中文，最多180字。明确模拟数据。只用给定事实，天气是假设，面条克数指明日预计用量。不要引用不存在的数据，不知道当地情况时给出条件式建议。净额不是利润，面条不是面粉。不得声称已记账、下单、修改数据，不编造折扣、克数、客流、库存或收入。不使用网址。' +
        JSON.stringify(brief)
      const done = ctx.wait(th.thread.id)
      done.catch(() => {})
      const result = await rpc('turn/start', {
        threadId: th.thread.id,
        effort: 'high',
        input: [{ type: 'text', text: prompt }],
        environments: [],
        approvalPolicy: 'never',
      })
      if (!result.turn.id) throw Error('turn')
      const response = await done
      if (!response || response.length > 550 || /[<>]|https?:|www\.|\d{9}/i.test(response))
        throw Error('format')
      return response.trim()
    })
  } finally {
    pending = false
  }
}
