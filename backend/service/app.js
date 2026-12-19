import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { waitForHotspot } from './redmi.js'
import { demoLauncher } from './classic.js'
import { createStore, integer, check, clean, hash, safeMatch, random, text, day } from './store.js'
import { assistant } from './assistant.js'
import { operations } from './operations.js'
import { orderTools } from './orders.js'
import { feedback, checkExamples } from './feedback.js'
import { segments } from './entry.js'
import { advice, briefing } from './subscription.js'
import { speech } from './speech.js'
import { makeEngine } from './engine.js'
import { access, networks, policy, listeners } from './access.js'
import { complianceGuard } from '../../shared/compliance.js'
const id = (req) => {
  const n = Number(req.params.id)
  check(integer(n))
  return n
}
const local = (req, res, next) => {
  check(req.local, 'PC', 403)
  next()
}
const owner = (req, res, next) => {
  check(req.role === 'owner', 'ACCESS', 403)
  next()
}
const staff = (req, res, next) => {
  check(['kitchen', 'owner'].includes(req.role), 'ACCESS', 403)
  next()
}
const json = (fn) => async (req, res) => {
  const data = await fn(req, res)
  if (!res.headersSent) res.json(data ?? { ok: true })
}
export function createService(opts = {}) {
  const root = resolve(opts.root || '.'),
    memory = opts.memory === true
  const loc = resolve(opts.location || join(root, 'local'))
  const paths = Object.fromEntries(
    ['web', 'engine', 'runtime', 'materials', 'downloads'].map((name) => [
      name,
      resolve(opts[name] || join(root, name)),
    ]),
  )
  const apk = join(paths.downloads, 'taoxianju.apk')
  const sign = opts.instance || random()
  const classic = demoLauncher(root),
    llm = makeEngine(paths.engine)
  const voice = speech(paths.engine, paths.runtime)
  const app = express(),
    net = listeners(app, 8006, opts.testLoopback ? '127.0.0.2' : '127.0.0.1')
  const modeFile = join(loc, 'mode.txt')
  if (!memory) mkdirSync(loc, { recursive: true })
  function open(mode) {
    const s = createStore(memory ? ':memory:' : join(loc, mode + '.sqlite'))
    s.set('trial', mode === 'trial' ? '1' : '0')
    s.backfill()
    const ops = operations(s),
      orders = orderTools(s)
    return {
      s,
      mode,
      ops,
      orders,
      assistant: assistant(s, orders, ops, llm),
      feedback: feedback(s),
      auth: access(s),
    }
  }
  const stores = {}
  const storeFor = (mode) => (stores[mode] ??= open(mode))
  const initial =
    !memory &&
    existsSync(modeFile) &&
    readFileSync(modeFile, 'utf8') === 'shop' &&
    storeFor('shop').s.get('password')
      ? 'shop'
      : 'trial'
  let current = storeFor(initial),
    epoch = random(10),
    closed = false
  const clients = new Set()
  let phoneSeen = 0,
    phoneMenu = 0
  const accessURL = () => (net.ip() ? 'http://' + net.ip() + ':8006' : null)
  const settings = (req) => ({
    role: req.role,
    local: req.local,
    epoch,
    serverNow: Date.now(),
    space: hash(current.s.get('secret')).slice(0, 16),
    device: req.device.slice(0, 12),
    trial: current.mode === 'trial',
    pin: req.local && !!current.s.get('password'),
    account: !!current.s.get('ownerName'),
    ownerName: req.role === 'owner' ? current.s.get('ownerName') : undefined,
    initialPin: req.role === 'owner' && current.s.get('initialPin') === '1',
    lastPhone: req.local && req.role === 'owner' ? phoneSeen : undefined,
    lastMenu: req.local && req.role === 'owner' ? phoneMenu : undefined,
    phone: req.local && !!net.ip(),
    speech: voice.present(),
    model: llm.status(),
    today: day(),
    version: '1.5.0',
    apk: existsSync(apk),
  })
  function broadcast(type = 'data', device) {
    for (const c of clients) {
      if (
        !c.res.writableEnded &&
        (type === 'menu' ||
          type === 'reset' ||
          (type === 'staff' && c.staff) ||
          type === 'session' ||
          device === c.device)
      )
        c.res.write('data: ' + type + '\n\n')
    }
  }
  const redmi =
    opts.waitForRedmi && !memory
      ? waitForHotspot(
          net,
          () => !closed && current.mode === 'trial',
          () => {
            if (!closed) broadcast('menu')
          },
        )
      : null
  const clearStreams = () => {
    for (const c of clients) c.res.end()
    clients.clear()
  }
  const beat = setInterval(() => {
    for (const c of clients) {
      if (c.expires && c.expires < Date.now()) {
        c.res.write('data: session\n\n')
        c.res.end()
        clients.delete(c)
      } else c.res.write(': local\n\n')
    }
  }, 16000)
  beat.unref()
  let lastDay = day()
  const kitchen = setInterval(() => {
    try {
      if (current.mode === 'trial') for (const id of current.orders.finishDue()) orderEvent(id)
      const today = day()
      if (lastDay !== today) {
        lastDay = today
        broadcast('menu')
      }
    } catch (e) {
      console.warn('Kitchen refresh failed', e.code)
    }
  }, 400)
  kitchen.unref()
  function orderEvent(id, menu) {
    const t = current.s.one('SELECT device FROM tickets WHERE order_id=?', id)
    broadcast(menu ? 'menu' : 'staff', t?.device)
  }
  function stop() {
    if (closed) return
    closed = true
    clearInterval(beat)
    clearInterval(kitchen)
    redmi?.stop()
    clearStreams()
    net.close()
    voice.stop()
    llm.stop()
    classic.stop()
    for (const c of Object.values(stores)) c.s.db.close()
  }
  app.disable('x-powered-by')
  app.use((req, res, next) => {
    if (redmi && !redmi.accept(req.socket.localAddress, req.socket.remoteAddress))
      return res.sendStatus(403)
    if (net.ip() && req.socket.localAddress === net.ip() && req.socket.remoteAddress !== net.ip()) {
      phoneSeen = Date.now()
      if (req.path === '/api/state')
        res.on('finish', () => {
          if (res.statusCode === 200) phoneMenu = Date.now()
        })
    }
    next()
  })
  app.use(policy(net))
  app.get('/app-info', (req, res) => res.json({ app: 'txj-shop-v1', version: '1.5.0' }))
  app.post('/close-local', local, (req, res) => {
    check(safeMatch(req.get('X-Instance'), sign), 'ACCESS', 403)
    res.on('finish', () => setImmediate(stop))
    res.json({ ok: true })
  })
  app.get('/download/taoxianju.apk', (req, res) => {
    check(existsSync(apk), 'MISSING', 404)
    res.set('Content-Type', 'application/vnd.android.package-archive')
    res.download('taoxianju.apk', 'taoxianju.apk', { root: paths.downloads })
  })
  const files = {
    windows: '陶仙居-本机完整版.zip',
    source: '陶仙居-源码与测试.zip',
    guide: '陶仙居-安装与试跑.pdf',
    check: '陶仙居-试跑记录.pdf',
    proof: '陶仙居-五单复核.zip',
  }
  app.get('/download/:id', local, (req, res) => {
    const f = Object.hasOwn(files, req.params.id) && files[req.params.id]
    check(f && existsSync(join(paths.downloads, f)), 'MISSING', 404)
    res.download(f, f, { root: paths.downloads })
  })
  app.get('/download-info', local, (req, res) =>
    res.json(
      Object.entries(files).map(([key, name]) => ({
        key,
        name,
        size: existsSync(join(paths.downloads, name))
          ? statSync(join(paths.downloads, name)).size
          : 0,
      })),
    ),
  )
  app.use('/api', (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      check(req.is('application/json') && req.get('X-Tao') === '1', 'TYPE', 415)
      check(req.get('X-Store') === epoch, 'RESET', 409)
    }
    current.auth.identify(req, res)
    current.auth.throttle('rate:' + req.device, 500)
    next()
  })
  app.use('/api', express.json({ limit: '4mb', strict: true }))
  app.use('/api', (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      check(req.body && typeof req.body === 'object' && !Array.isArray(req.body))
      check(req.get('X-Store') === epoch, 'RESET', 409)
    }
    next()
  })
  app.get(
    '/api/init',
    json((req) => settings(req)),
  )
  app.get('/api/events', (req, res) => {
    check(clients.size < 300, 'BUSY', 429)
    res.set({
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    })
    res.flushHeaders()
    const c = {
      res,
      device: req.device,
      staff: req.role !== 'guest',
      expires: req.session?.expires,
    }
    clients.add(c)
    res.write('data: linked\n\n')
    res.on('close', () => clients.delete(c))
  })
  app.get(
    '/api/menu',
    json(() => current.s.menu()),
  )
  app.get(
    '/api/state',
    json((req) => {
      const { s, orders } = current
      const profile = settings(req)
      if (req.role === 'owner' && req.query.staff === '1') {
        const alerts = current.feedback.alerts()
        profile.attention = { count: alerts.length, id: alerts[0] || 0 }
      }
      return {
        profile,
        menu: s.menu(),
        orders: orders.list('guest', req.device),
        member: s.member(s.deviceMember(req.device)),
        staff:
          req.query.staff === '1' && req.role !== 'guest' ? orders.list(req.role, req.device) : [],
      }
    }),
  )
  app.get('/api/photo/:id', (req, res) => {
    const image = current.s.one('SELECT mime,bytes FROM dish_images WHERE item=?', id(req))
    check(image, 'MISSING', 404)
    res.set('Content-Type', image.mime).end(Buffer.from(image.bytes))
  })
  app.post(
    '/api/login',
    json((req, res) => current.auth.login(req, res)),
  )
  app.post(
    '/api/logout',
    json((req, res) => {
      current.auth.logout(req, res)
      broadcast('session', req.device)
      return { ok: true }
    }),
  )
  // The counter screen can show one table code and anonymous pickup progress.
  // A guest on the LAN still needs to scan a physical code to change tables.
  app.get(
    '/api/counter/table/:id',
    local,
    json((req) => {
      const table = req.params.id
      const { s } = current
      check(
        /^\d{2,3}$/.test(table) &&
          integer(Number(table), 1, +s.get('tables')) &&
          table === String(Number(table)).padStart(2, '0'),
        'TABLE',
      )
      const host = accessURL()
      const active = s
        .all(
          "SELECT o.id, o.status FROM orders o JOIN tickets t ON t.order_id=o.id WHERE o.table_no=? AND t.cancelled IS NULL AND o.status IN ('pending','preparing','ready') ORDER BY o.id DESC",
          table,
        )
        .map((o) => ({ pickup: 'T' + String(o.id).padStart(4, '0'), stage: o.status }))
      return {
        table,
        url: host ? host + '/?table=' + table + '&k=' + s.tableKey(table) : null,
        active,
      }
    }),
  )
  app.get(
    '/api/customer',
    json((req) => ({
      orders: current.orders.list('guest', req.device),
      member: current.s.member(current.s.deviceMember(req.device)),
    })),
  )
  app.post(
    '/api/order-lookup',
    json((req) => {
      const key = text(req.body.request_id, 80, 16)
      const row = current.s.one(
        'SELECT order_id FROM tickets WHERE device=? AND request_id=?',
        req.device,
        key,
      )
      return { order: row ? current.orders.read(row.order_id, 'guest', req.device) : null }
    }),
  )
  app.post(
    '/api/order',
    json((req) => {
      current.auth.throttle('order:' + req.device, 24)
      const result = current.orders.create(req.body, req.device, !req.local)
      if (!result.replayed) orderEvent(result.order.id, result.changed)
      return result
    }),
  )
  app.post(
    '/api/order/:id/pickup',
    json((req) => {
      const order = current.orders.pickup(id(req), req.body, req.device)
      orderEvent(id(req))
      return order
    }),
  )
  app.post(
    '/api/order/:id/cancel',
    json((req) => {
      const result = current.orders.act(
        id(req),
        { action: 'cancel', reason: '顾客取消' },
        'guest',
        req.device,
      )
      orderEvent(id(req), result.changed)
      return result
    }),
  )
  app.post(
    '/api/order/:id/help',
    json((req) => {
      current.auth.throttle('help:' + req.device, 12)
      const r = current.orders.call(id(req), req.device, req.body.issue)
      orderEvent(id(req))
      return r
    }),
  )
  app.post(
    '/api/order/:id/review',
    json((req) => {
      const r = current.orders.review(id(req), req.body, req.device)
      orderEvent(id(req))
      return r
    }),
  )
  app.post(
    '/api/club/:action',
    json((req) => {
      const { ops, auth } = current
      auth.throttle('club:' + req.device, 30)
      const f = {
        join: () => ops.enroll(req.device, req.body),
        purchase: () => ops.purchase(req.device, req.body),
        consent: () => ops.consent(req.device, req.body.on),
        transfer: () => ops.transfer(req.device, req.body.code),
      }
      check(Object.hasOwn(f, req.params.action))
      const answer = f[req.params.action]()
      broadcast('staff', req.device)
      return answer
    }),
  )
  app.post(
    '/api/talk',
    json(async (req) => {
      const byOwner = req.body.shop === true
      if (byOwner) check(req.role === 'owner', 'ACCESS', 403)
      current.auth.throttle('talk:' + req.device, 45)
      if (!req.local) current.auth.throttle('llm:' + req.socket.remoteAddress, 45)
      const at = epoch,
        result = await current.assistant.talk(req.body, req.device, byOwner)
      check(at === epoch, 'RESET', 409)
      if (
        byOwner &&
        req.body.codex === true &&
        !result.entry &&
        !result.change &&
        !memory &&
        !/账号|密码|电话|客户|隐私|会员|地址|https?:|[<>]|[0-9]{7}|记账|卖了.*碗|进了|买了|导入|星|好评|中评|差评|评价|复购|回头客|券/.test(
          req.body.text,
        )
      ) {
        const summary = briefing(
          req.body.text,
          result.prep || current.ops.prep(),
          current.ops.dashboard().daily,
        )
        if (summary) {
          current.auth.throttle('advice:' + req.device, 8)
          try {
            const output = await advice(join(loc, 'advisor'), summary)
            check(at === epoch, 'RESET', 409)
            if (!complianceGuard(output)) throw Error('format')
            result.message =
              (summary.含模拟数据 ? '含试用数据 · ' : '') +
              'Codex 经营建议\n' +
              output +
              (result.prep ? '\n\n本机测算\n' + result.message : '')
            result.method = 'Codex 订阅 · 脱敏分析'
          } catch {
            result.method = 'Codex 未返回可用建议 · 本机回答'
          }
        }
      }
      check(at === epoch, 'RESET', 409)
      return result
    }),
  )
  app.post(
    '/api/voice',
    json(async (req) => {
      current.auth.throttle('voice:' + req.device, 20)
      if (!req.local) current.auth.throttle('speech:' + req.socket.remoteAddress, 25)
      check(typeof req.body.audio === 'string' && req.body.audio.length <= 3850000, 'VOICE', 422)
      if (req.body.book) check(req.role === 'owner', 'ACCESS', 403)
      const data = Buffer.from(req.body.audio, 'base64')
      return await voice.listen(data, current.s.menu().items, req.body.book === true)
    }),
  )
  app.use('/api/staff', staff)
  app.get(
    '/api/staff/orders',
    json((req) => current.orders.list(req.role, req.device)),
  )
  app.post(
    '/api/staff/order/:id/help',
    json((req) => {
      const r = current.orders.handle(id(req), req.role, req.body.id, req.body.done)
      orderEvent(id(req))
      return r
    }),
  )
  app.post(
    '/api/staff/order/:id',
    json((req) => {
      const answer = current.orders.act(id(req), req.body, req.role, req.device)
      orderEvent(id(req), answer.changed)
      return answer
    }),
  )
  app.use('/api/manage', owner)
  app.use(
    '/api/manage/art',
    express.static(join(paths.materials, 'art140'), {
      dotfiles: 'deny',
      index: false,
      redirect: false,
    }),
  )
  app.post(
    '/api/manage/password',
    json((req, res) => {
      current.auth.changePassword(req, res)
      broadcast('session')
      clearStreams()
      return { ok: true }
    }),
  )
  app.get(
    '/api/manage/dashboard',
    json((req) => current.ops.dashboard(req.query.day)),
  )
  app.get(
    '/api/manage/monthly',
    json((req) => current.ops.monthly(req.query.day)),
  )
  app.get(
    '/api/manage/prep',
    json((req) => current.ops.prep(req.query.day, req.query.weather)),
  )
  app.post(
    '/api/manage/segments',
    json((req) => segments(text(req.body.text, 600, 1), current.s.menu().items)),
  )
  app.post(
    '/api/manage/ledger',
    json((req) => {
      const answer = current.ops.ledger(req.body)
      if (answer.id) broadcast('staff')
      return answer
    }),
  )
  app.post(
    '/api/manage/void/:id',
    json((req) => {
      current.ops.voidEntry(id(req), req.body.reason)
      broadcast('staff')
    }),
  )
  app.get(
    '/api/manage/members',
    json((req) => current.ops.members(Number(req.query.days || 0))),
  )
  app.post(
    '/api/manage/members/:id/coupon',
    json((req) => {
      const result = current.ops.issue(id(req), req.body.choice)
      broadcast('staff', current.s.one('SELECT key FROM devices WHERE member=?', id(req))?.key)
      return result
    }),
  )
  app.post(
    '/api/manage/members/:id/remind',
    json((req) => {
      current.ops.remind(id(req))
      broadcast('staff', current.s.one('SELECT key FROM devices WHERE member=?', id(req))?.key)
    }),
  )
  app.get(
    '/api/manage/review-check',
    json(() => checkExamples()),
  )
  app.get(
    '/api/manage/feedback',
    json(() => current.feedback.list()),
  )
  app.post(
    '/api/manage/feedback/samples',
    json(() => {
      check(current.mode === 'trial', 'ACCESS', 403)
      const added = current.s.tx(() => current.feedback.addSamples())
      broadcast('staff')
      return { added }
    }),
  )
  app.post(
    '/api/manage/feedback',
    json((req) => {
      current.feedback.insert(req.body)
      broadcast('staff')
    }),
  )
  app.post(
    '/api/manage/feedback/:id/rate',
    json((req) => {
      current.feedback.rate(id(req), req.body)
      broadcast('staff')
    }),
  )
  app.post(
    '/api/manage/feedback/:id/rewrite',
    json((req) => {
      current.auth.throttle('rewrite:' + req.device, 20)
      return current.feedback.rewrite(id(req), req.body, llm)
    }),
  )
  app.post(
    '/api/manage/feedback/:id/reply',
    json((req) => {
      const oid = current.feedback.send(id(req), req.body)
      if (oid) orderEvent(oid)
      else broadcast('staff')
    }),
  )
  app.post(
    '/api/manage/auto-kitchen',
    json((req) => {
      check(current.mode === 'trial' && typeof req.body.enabled === 'boolean', 'ACCESS', 403)
      current.s.tx(() => {
        current.s.set('autoKitchen', req.body.enabled ? '1' : '0')
        current.s.audit('owner', req.body.enabled ? '开启试用自动接单' : '关闭试用自动接单')
        current.s.bump()
      })
      broadcast('menu')
      return { ok: true }
    }),
  )
  app.post(
    '/api/manage/menu',
    json((req) => {
      const { s } = current
      check(s.menu().items.length < 250 || req.body.id, 'LIMIT')
      const key = s.tx(() => s.edit(req.body))
      broadcast('menu')
      return { key, menu: s.menu() }
    }),
  )
  app.post(
    '/api/manage/shop',
    json((req) => {
      const { s } = current
      s.tx(() => {
        const { open, tables, name } = req.body
        check(typeof open === 'boolean' && integer(tables, 1, 200))
        const n = text(name, 28, 1)
        check(complianceGuard(n), 'WORDS')
        check(s.menu().version === req.body.version, 'STALE', 409)
        s.run('UPDATE shop_settings SET name=? WHERE id=1', n)
        s.set('open', +open)
        s.set('tables', tables)
        s.bump()
        s.audit('owner', '门店设置', open ? '接单' : '暂停', tables + ' 桌')
      })
      broadcast('menu')
      return s.menu()
    }),
  )
  app.get(
    '/api/manage/audit',
    json(() => current.s.all('SELECT * FROM action_log ORDER BY id DESC LIMIT 60')),
  )
  app.get(
    '/api/manage/table/:id',
    json((req) => {
      const table = text(req.params.id, 3, 1)
      check(/^\d{1,3}$/.test(table) && integer(Number(table), 1, +current.s.get('tables')))
      return { table, key: current.s.tableKey(table), url: accessURL() }
    }),
  )
  app.use('/api/manage/pc', local)
  app.post(
    '/api/manage/pc/classic',
    json(() => classic.start()),
  )
  app.get(
    '/api/manage/pc/status',
    json(() => ({
      waitingRedmi: !!redmi?.waiting(),
      ips: networks(),
      address: accessURL(),
      setup: !!storeFor('shop').s.get('password'),
      active: current.s.one(
        "SELECT count(*) n FROM orders o JOIN tickets t ON o.id=t.order_id WHERE o.status<>'completed' AND t.cancelled IS NULL",
      ).n,
      paired: current.s.one('SELECT count(*) n FROM staff_sessions WHERE expires>?', Date.now()).n,
    })),
  )
  app.post(
    '/api/manage/pc/lan',
    json(async (req) => {
      if (req.body.enabled === false) {
        redmi?.stop()
        net.off()
        current.auth.revoke(req)
        broadcast('session')
      } else {
        check(req.body.enabled === true)
        if (redmi?.waiting()) redmi.stop()
        await net.on(req.body.ip)
        phoneSeen = phoneMenu = 0
      }
      current.s.audit('owner', net.ip() ? '开启手机连接' : '关闭手机连接')
      return { address: accessURL() }
    }),
  )
  app.post(
    '/api/manage/pc/pair',
    json((req) => {
      check(net.ip(), 'NETWORK', 409)
      return current.auth.pair(req.body.role)
    }),
  )
  app.post(
    '/api/manage/pc/revoke',
    json((req) => {
      current.auth.revoke(req)
      broadcast('session')
    }),
  )
  app.post(
    '/api/manage/pc/rotate',
    json((req) => {
      current.s.set('tableKey', random(32))
      current.s.audit('owner', '换新桌码')
      broadcast('menu')
    }),
  )
  app.post(
    '/api/manage/pc/mode',
    json((req, res) => {
      const { mode, pin } = req.body
      check(['trial', 'shop'].includes(mode) && mode !== current.mode && req.body.confirm === true)
      check(
        !current.s.one(
          "SELECT 1 FROM orders o JOIN tickets t ON o.id=t.order_id WHERE o.status<>'completed' AND t.cancelled IS NULL",
        ),
        'ACTIVE',
        409,
      )
      const target = storeFor(mode)
      if (mode === 'shop') {
        if (target.s.get('password')) check(target.auth.verify(pin), 'AUTH', 403)
        else target.auth.enrollPassword(pin)
      } else check(current.auth.verify(pin), 'AUTH', 403)
      if (!memory) {
        writeFileSync(modeFile + '.new', mode)
        renameSync(modeFile + '.new', modeFile)
      }
      net.off()
      current.auth.clear()
      broadcast('reset')
      clearStreams()
      current = target
      current.auth.clear()
      current.s.audit('owner', '切换为' + (mode === 'trial' ? '试用' : '营业'))
      epoch = random(10)
      return { restart: true }
    }),
  )
  app.post(
    '/api/manage/pc/backup',
    json(() => {
      check(!memory, 'DISABLED')
      const dir = join(loc, 'backups')
      mkdirSync(dir, { recursive: true })
      const name = current.mode + '-' + day() + '-' + Date.now() + '.sqlite'
      current.s.db.prepare('VACUUM INTO ?').run(join(dir, name))
      current.s.audit('owner', '本机备份', name)
      return { name }
    }),
  )
  app.use('/api', (req, res) => res.status(404).json({ code: 'MISSING' }))
  app.use(
    '/review',
    local,
    express.static(join(paths.materials, 'review'), { dotfiles: 'deny', fallthrough: false }),
  )
  app.use(
    '/order-20',
    local,
    (req, res, next) => {
      res.set(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
      )
      next()
    },
    express.static(join(paths.materials, 'order-20'), { dotfiles: 'deny', fallthrough: false }),
  )
  app.use(express.static(paths.web, { dotfiles: 'deny', index: 'live.html' }))
  app.use((req, res) => res.status(404).type('text').send('未找到该内容'))
  app.use((err, req, res, next) => {
    const code = err.body?.code
    const status = integer(err.status, 400, 599) ? err.status : 500
    if (status === 500)
      console.error('服务异常', err.code || err.name, err.stack?.split('\n')[1] || '')
    if (!res.headersSent)
      res
        .status(status)
        .json(
          code ? err.body : { code: status === 413 ? 'SIZE' : status === 400 ? 'INPUT' : 'SERVER' },
        )
  })
  return {
    app,
    net,
    stop,
    start: net.start,
    get current() {
      return current
    },
    get epoch() {
      return epoch
    },
    voice,
    llm,
  }
}
