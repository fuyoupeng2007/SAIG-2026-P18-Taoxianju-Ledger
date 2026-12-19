import Reviews from './Reviews.js'
import Members from './Members.js'
import Ledger from './Ledger.js'
import express from 'express'
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { WebSocketServer, WebSocket } from 'ws'
import { openDb } from './db.js'
import { chat } from './agent.js'
import { complianceGuard } from '../shared/compliance.js'
import { stages, sizes, hasSize, unitPrice } from '../shared/menu.js'

function check(ok, code = 'INVALID_INPUT', status = 400, extra = {}) {
  if (!ok)
    throw Object.assign(new Error(code), {
      status,
      body: { code, error: code, ...extra },
    })
}
const validText = (s, max) => typeof s === 'string' && s.length <= max
const idOf = (s) => {
  const id = Number(s)
  check(Number.isSafeInteger(id) && id > 0)
  return id
}
export function createShop(db = openDb(), localOnly = false) {
  const app = express(),
    server = createServer(app)
  const ws = new WebSocketServer({ server, path: '/ws', maxPayload: 8192 })
  ws.on('connection', (s) => s.on('error', () => s.terminate()))
  function broadcast(type, data) {
    const payload = JSON.stringify({ type, data })
    for (const s of ws.clients)
      if (s.readyState === WebSocket.OPEN) s.send(payload)
  }
  server.once('close', () => db.close())
  const one = (q, ...args) => db.prepare(q).get(...args)
  const all = (q, ...args) => db.prepare(q).all(...args)
  const run = (q, ...args) => db.prepare(q).run(...args)
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  const menu = () => ({
    ...one('SELECT name,version FROM shop_settings WHERE id=1'),
    categories: all('SELECT * FROM menu_categories'),
    items: all(
      'SELECT id,category_id,name,description,price_cents,sold_out,version,(SELECT ai FROM dish_images WHERE item=menu_items.id) AS photo FROM menu_items WHERE deleted=0 ORDER BY category_id,id',
    ).map((i) => ({ ...i, sold_out: !!i.sold_out })),
  })
  const orders = (id) => {
    const rows = all(
      'SELECT o.*, t.received_at,t.elapsed_ms FROM orders o JOIN kitchen_tickets t ON o.id=t.order_id ' +
        (id ? 'WHERE o.id=?' : 'ORDER BY o.id DESC'),
      ...(id ? [id] : []),
    )
    const stmt = db.prepare('SELECT * FROM order_items WHERE order_id=?')
    return rows.map((row) => ({ ...row, items: stmt.all(row.id) }))
  }
  app.disable('x-powered-by')
  app.use('/api/admin/menu', express.json({ limit: '3mb' }))
  app.use('/api/book/voice', express.json({limit:'4mb'}))
  app.use(express.json({ limit: '512kb' }))
  app.get('/api/dish-image/:id', (req, res) => {
    const img = one(
      'SELECT mime,bytes FROM dish_images JOIN menu_items ON item=id WHERE id=? AND deleted=0',
      idOf(req.params.id),
    )
    check(img, 'NOT_FOUND', 404)
    res
      .set({
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Type': img.mime,
      })
      .send(Buffer.from(img.bytes))
  })
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (['PATCH', 'POST'].includes(req.method))
      check(
        req.body && typeof req.body === 'object' && !Array.isArray(req.body),
      )
    next()
  })



  Ledger({ app, db, one, all, run, transaction, check, menu })
  app.get('/api/health', (_, res) => res.json({ ok: true }))
  app.get('/api/db/overview', (_, res) => {
    const tables = all(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    ).map(({ name }) => ({
      name,
      rows: one(`SELECT count(*) AS count FROM "${name.replaceAll('"', '""')}"`)
        .count,
    }))
    const journal_mode = one('PRAGMA journal_mode')?.journal_mode || 'unknown'
    const foreign_keys = !!one('PRAGMA foreign_keys')?.foreign_keys
    res.json({
      ok: true,
      table_count: tables.length,
      total_rows: tables.reduce((sum, t) => sum + t.rows, 0),
      journal_mode,
      foreign_keys,
      tables,
    })
  })
  app.get('/api/shop/network-info', (_, res) => {
    const ips = Object.values(networkInterfaces())
      .flat()
      .filter((i) => i.family === 'IPv4' && !i.internal)
      .map((i) => i.address)
    res.json({
      local: 'http://127.0.0.1:3006',
      lan: localOnly ? [] : ips.map((ip) => 'http://' + ip + ':3006'),
    })
  })
  app.get('/api/menu', (_, res) => res.json(menu()))
  function edit(req, res) {
    const result = transaction(() => {
      const id = req.params.id ? idOf(req.params.id) : 0
      const old = id
        ? one('SELECT * FROM menu_items WHERE id=? AND deleted=0', id)
        : { category_id: 1, description: '', sold_out: 0 }
      check(old, 'NOT_FOUND', 404)
      const { name, description, category_id, price_cents, sold_out } = {
        ...old,
        ...req.body,
      }
      check(validText(name, 32) && name.trim() && validText(description, 100))
      check(complianceGuard(name, description), 'COMPLIANCE_BLOCKED')
      check(
        Number.isInteger(price_cents) &&
          price_cents > 0 &&
          price_cents <= 999999 &&
          [0, 1, true, false].includes(sold_out) &&
          [1, 2, 3, 4].includes(category_id),
      )
      if (req.body?.version !== undefined)
        check(old.version === req.body.version, 'STALE_ITEM', 409)
      const del = req.method === 'DELETE'
      check(
        !one(
          'SELECT id FROM menu_items WHERE deleted=0 AND name=? AND id<>?',
          name.trim(),
          id,
        ),
        'DUPLICATE_NAME',
      )
      const fields = [
        category_id,
        name.trim(),
        description.trim(),
        price_cents,
        Number(sold_out),
      ]
      if (id)
        run(
          'UPDATE menu_items SET category_id=?,name=?,description=?,price_cents=?,sold_out=?,version=version+1,deleted=? WHERE id=?',
          ...fields,
          Number(del),
          id,
        )
      const key =
        id ||
        run(
          'INSERT INTO menu_items(category_id,name,description,price_cents,sold_out) VALUES(?,?,?,?,?)',
          ...fields,
        ).lastInsertRowid
      const photo = req.body?.imageData
      if (del || photo === null)
        run('DELETE FROM dish_images WHERE item=?', key)
      else if (photo !== undefined) {
        const m =
          typeof photo === 'string' &&
          /^data:image\/(png|jpeg|webp);base64,([a-zA-Z0-9+/=]+)$/.exec(photo)
        check(
          m && req.body.authorized === true && typeof req.body.ai === 'boolean',
          'IMAGE_REJECTED',
        )
        const bytes = Buffer.from(m[2], 'base64'),
          head = bytes.subarray(0, 12).toString('hex')
        check(
          bytes.length > 32 &&
            bytes.length <= 2097152 &&
            (m[1] === 'png'
              ? head.startsWith('89504e470d0a1a0a')
              : m[1] === 'jpeg'
                ? head.startsWith('ffd8ff')
                : head.startsWith('52494646') && head.endsWith('57454250')),
          'IMAGE_REJECTED',
        )
        run(
          'INSERT OR REPLACE INTO dish_images VALUES(?,?,?,?)',
          key,
          'image/' + m[1],
          bytes,
          Number(req.body.ai),
        )
      }
      run('UPDATE shop_settings SET version=version+1 WHERE id=1')
      return { id: key, menu: menu() }
    })
    broadcast('menu_updated', result.menu)
    res.status(req.method === 'POST' ? 201 : 200).json({
      id: result.id,
      version: result.menu.version,
      item: result.menu.items.find((i) => i.id === result.id),
    })
  }
  app.post('/api/admin/menu', edit)
  app.patch('/api/admin/menu/:id', edit)
  app.delete('/api/admin/menu/:id', edit)
  app.post('/api/agent/chat', (req, res) => {
    const { message } = req.body
    check(validText(message, 300) && message.trim())
    res.json(chat(message, menu()))
  })
  app.get('/api/orders', (_, res) => res.json(orders()))
  app.post('/api/orders', (req, res) => {
    const order = transaction(() => {
      const {
        table_no = '01',
        mode = 'dine_in',
        scan_started_at = Date.now(),
        version,
        expected_total_cents,
        items,
      } = req.body
      const scan =
        typeof scan_started_at === 'string'
          ? Date.parse(scan_started_at)
          : scan_started_at
      check(
        Number.isSafeInteger(scan) && scan >= 0 && scan <= Date.now() + 60000,
      )
      check(
        validText(table_no, 8) &&
          /^[A-Za-z0-9-]+$/.test(table_no) &&
          ['dine_in', 'takeaway'].includes(mode),
      )
      check(Array.isArray(items) && items.length > 0 && items.length <= 100)
      const current = menu()
      const conflict = () =>
        check(false, 'PRICE_OR_STOCK_CHANGED', 409, { menu: current })
      const lines = items.map((line) => {
        check(line && typeof line === 'object')
        const { menu_item_id, quantity, spec = '标准', note = '' } = line
        check(
          Number.isSafeInteger(menu_item_id) &&
            Number.isInteger(quantity) &&
            quantity >= 1 &&
            quantity <= 99,
        )
        const item = current.items.find((i) => i.id === menu_item_id)
        if (!item) conflict()
        check(!item.sold_out, 'ITEM_SOLD_OUT', 409, { menu: current })
        check(validText(note, 50) && complianceGuard(note))
        return { item, quantity, spec, note }
      })
      if (version !== current.version) conflict()
      let total = 0
      for (const line of lines) {
        check(
          line.spec === '标准' ||
            (typeof line.spec === 'string' &&
              hasSize(line.item) &&
              Object.hasOwn(sizes, line.spec)),
        )
        line.price = unitPrice(line.item, line.spec)
        total += line.price * line.quantity
      }
      if (total !== expected_total_cents) conflict()
      const now = Date.now()
      const id = run(
        'INSERT INTO orders(owner_account_id,table_no,mode,total_cents,scan_started_at,created_at) VALUES(1,?,?,?,?,?)',
        table_no,
        mode,
        total,
        scan,
        now,
      ).lastInsertRowid
      for (const { item, quantity, spec, note, price } of lines)
        run(
          'INSERT INTO order_items(order_id,menu_item_id,name,spec,note,quantity,price_cents,subtotal_cents) VALUES(?,?,?,?,?,?,?,?)',
          id,
          item.id,
          item.name,
          spec,
          note,
          quantity,
          price,
          price * quantity,
        )
      const received = Date.now()
      run(
        'INSERT INTO kitchen_tickets(order_id,received_at,elapsed_ms) VALUES(?,?,?)',
        id,
        received,
        Math.max(0, received - scan),
      )
      return orders(id)[0]
    })
    broadcast('order_created', order)
    res.status(201).json(order)
  })
  app.patch('/api/orders/:id/status', (req, res) => {
    const id = idOf(req.params.id),
      keys = Object.keys(stages),
      n = keys.indexOf(req.body.status)
    check(n > 0)
    check(
      run(
        'UPDATE orders SET status=? WHERE id=? AND status=?',
        keys[n],
        id,
        keys[n - 1],
      ).changes,
      'STATUS_CHANGED',
      409,
    )
    const order = orders(id)[0]
    broadcast('order_status_updated', order)
    res.json(order)
  })
  app.use((err, req, res, next) => {
    if (!err.body?.code && !err.status) console.error(err)
    res
      .status(err.status || 500)
      .json(
        err.body?.code
          ? err.body
          : { code: err.status ? 'INVALID_INPUT' : 'SERVER_ERROR' },
      )
  })
  return { server, ws, app }
}
export async function listen(db) {
  const shop = createShop(db)
  await new Promise((resolve, reject) =>
    shop.server.once('error', reject).listen(8006, '0.0.0.0', resolve),
  )
  return shop
}
if (import.meta.main) await listen()
