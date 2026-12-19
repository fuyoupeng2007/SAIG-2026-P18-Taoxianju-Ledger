import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto'
import { recognize } from './recognize.js'

import {parse} from '../shared/ledger.js'
export {parse, number} from '../shared/ledger.js'
const today = () => new Date(Date.now() + 28800000).toISOString().slice(0, 10)
const move = (day, n) =>
  new Date(Date.parse(day) + 86400000 * n).toISOString().slice(0, 10)
const random = () => randomBytes(24).toString('hex')
export default function Ledger({
  app,
  db,
  one,
  all,
  run,
  transaction,
  check,
  menu,
}) {
  for (const [table, cols] of Object.entries({
    owner_accounts: ['login TEXT', 'salt TEXT', 'digest TEXT'],
    ledger_entries: [
      'day TEXT',
      'goods TEXT',
      'quantity INTEGER',
      'unit TEXT',
      'demo INTEGER DEFAULT 0',
    ],
  })) {
    for (const col of cols)
      if (
        !all('PRAGMA table_info(' + table + ')').some(
          (x) => x.name === col.split(' ')[0],
        )
      )
        db.exec('ALTER TABLE ' + table + ' ADD COLUMN ' + col)
  }
  db.exec(
    'CREATE UNIQUE INDEX IF NOT EXISTS owner_login ON owner_accounts(login)',
  )
  const sessions = new Map()
  app.post('/api/book/auth', (req, res) => {
    const { login, password, create } = req.body
    check(
      typeof login === 'string' &&
        /^[\p{L}0-9_-]{2,24}$/u.test(login) &&
        typeof password === 'string' &&
        password.length >= 8 &&
        password.length <= 80,
      'CREDENTIALS',
    )
    let user = one('SELECT * FROM owner_accounts WHERE login=?', login)
    if (create === true) {
      check(!user, 'EXISTS', 409)
      const salt = random()
      const id = run(
        'INSERT INTO owner_accounts(name,login,salt,digest) VALUES(?,?,?,?)',
        login,
        login,
        salt,
        scryptSync(password, salt, 32).toString('hex'),
      ).lastInsertRowid
      user = { id }
    } else
      check(
        user &&
          timingSafeEqual(
            Buffer.from(user.digest, 'hex'),
            scryptSync(password, user.salt, 32),
          ),
        'DENIED',
        401,
      )
    const token = random()
    sessions.set(token, { id: user.id, until: Date.now() + 3600000 })
    res.json({ token })
  })
  app.use('/api/book', (req, res, next) => {
    const key = req.get('Authorization'),
      user = sessions.get(key)
    check(user && user.until > Date.now(), 'LOCKED', 401)
    if (req.path === '/logout') {
      sessions.delete(key)
      return res.json({ ok: true })
    }
    req.owner = user.id
    next()
  })
  app.post('/api/book/voice', async (req, res) => {
    const { audio } = req.body
    check(
      typeof audio === 'string' &&
        audio.length <= 3900000 &&
        audio.startsWith('UklGR'),
      'VOICE',
    )
    try {
      res.json(await recognize(Buffer.from(audio, 'base64')))
    } catch (e) {
      check(
        false,
        ['ENGINE', 'QUIET'].includes(e.message) ? e.message : 'VOICE',
      )
    }
  })
  const insert = (owner, day, x, demo = 0) =>
    run(
      'INSERT INTO ledger_entries(owner_account_id,day,goods,quantity,unit,amount_cents,created_at,demo) VALUES(?,?,?,?,?,?,?,?)',
      owner,
      day,
      x.goods,
      x.quantity,
      x.unit,
      x.amount_cents,
      Date.now(),
      demo,
    )
  app.post('/api/book/seed', (req, res) => {
    const id = req.owner
    check(
      !one('SELECT id FROM ledger_entries WHERE owner_account_id=?', id),
      'NOT_EMPTY',
    )
    transaction(() => {
      for (let i = 1; i <= 30; i++) {
        const day = move(today(), -i)
        const amount = 25 + ((i * 11) % 23)
        insert(
          id,
          day,
          {
            goods: '鱼籽炸酱面',
            quantity: amount,
            unit: '碗',
            amount_cents: amount * 1600,
          },
          1,
        )
        insert(
          id,
          day,
          {
            goods: '热干面',
            quantity: 18 + (i % 6),
            unit: '碗',
            amount_cents: (18 + (i % 6)) * 700,
          },
          1,
        )
        insert(
          id,
          day,
          { goods: '面条', quantity: 18, unit: '斤', amount_cents: -9000 },
          1,
        )
        run(
          'INSERT INTO daily_weather_sales VALUES(?,?,?,?)',
          id,
          day,
          ['晴', '阴', '雨'][i % 3],
          amount * 1600 + (18 + (i % 6)) * 700,
        )
      }
    })
    res.json({ days: 30 })
  })
  app.post('/api/book/entry', (req, res) => {
    const { text, confirm } = req.body
    check(typeof text === 'string' && text.length <= 100)
    const entry = parse(text, menu().items)
    check(entry, 'PARSE')
    if (confirm !== undefined) {
      check(JSON.stringify(entry) === JSON.stringify(confirm), 'CHANGED', 409)
      insert(req.owner, today(), entry)
    }
    res.json(entry)
  })
  app.get('/api/book', (req, res) => {
    const day = req.query.day || today()
    check(
      /^\d{4}-\d\d-\d\d$/.test(day) &&
        Number.isFinite(Date.parse(day)) &&
        move(day, 0) === day &&
        day <= today(),
    )
    const start = move(day, -6)
    const entries = all(
      'SELECT id,day,goods,quantity,unit,amount_cents,demo FROM ledger_entries WHERE owner_account_id=? AND day BETWEEN ? AND ? ORDER BY id DESC',
      req.owner,
      start,
      day,
    )
    const rows = Array.from({ length: 7 }, (_, i) => {
      const d = move(start, i),
        lines = entries.filter((x) => x.day === d)
      const sum = (sign) =>
        lines.reduce((a, x) => a + Math.max(0, x.amount_cents * sign), 0)
      return {
        day: d,
        income: sum(1),
        cost: sum(-1),
        bowls: lines
          .filter((x) => x.unit === '碗' && x.amount_cents > 0)
          .reduce((n, x) => n + x.quantity, 0),
      }
    })
    res.json({
      today: today(),
      day,
      start,
      rows,
      entries,
      empty: !one(
        'SELECT id FROM ledger_entries WHERE owner_account_id=?',
        req.owner,
      ),
    })
  })
}
