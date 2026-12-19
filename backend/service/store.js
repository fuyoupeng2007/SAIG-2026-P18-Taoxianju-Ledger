import { randomBytes, createHash, timingSafeEqual, createHmac } from 'node:crypto'
import { describeCoupon, offers, startingPoints, drinkTotal } from '../../shared/club.js'
import { clean } from '../../shared/privacy.js'
import { openDb } from '../db.js'
import { complianceGuard } from '../../shared/compliance.js'
import { hasSize, unitPrice, sizes } from '../../shared/menu.js'
export const random = (len = 24) => randomBytes(len).toString('base64url')
export const hash = (s) => createHash('sha256').update(s).digest('hex')
export const safeMatch = (a, b) =>
  typeof a === 'string' &&
  typeof b === 'string' &&
  timingSafeEqual(Buffer.from(hash(a), 'hex'), Buffer.from(hash(b), 'hex'))
export const day = (now = Date.now()) => new Date(now + 28800000).toISOString().slice(0, 10)
export const plus = (date, count) =>
  new Date(Date.parse(date) + 86400000 * count).toISOString().slice(0, 10)
export function check(b, code = 'INPUT', status = 400, extra = {}) {
  if (!b) throw Object.assign(new Error(code), { status, body: { code, ...extra } })
}
export const integer = (n, a = 1, b = 1000000000) => Number.isSafeInteger(n) && n >= a && n <= b
export function text(s, n, min = 0) {
  check(
    typeof s === 'string' &&
      s.trim().length >= min &&
      s.length <= n &&
      !/[\x00-\x08\x0b\x0c\x0e-\x1f]/u.test(s),
  )
  return s.trim()
}
export function validDay(d) {
  check(
    typeof d === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(d) &&
      Number.isFinite(Date.parse(d)) &&
      plus(d, 0) === d &&
      d <= day() &&
      d >= '2000-01-01',
  )
  return d
}
export function nonce(v) {
  check(typeof v === 'string' && /^[a-zA-Z0-9_-]{16,80}$/.test(v), 'KEY')
  return v
}
export { clean }
export function createStore(path) {
  const db = openDb(path)
  const one = (q, ...a) => db.prepare(q).get(...a)
  const all = (q, ...a) => db.prepare(q).all(...a)
  const run = (q, ...a) => db.prepare(q).run(...a)
  const tx = (f) => {
    db.exec('BEGIN IMMEDIATE')
    try {
      const x = f()
      db.exec('COMMIT')
      return x
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  const column = (table, field) => {
    if (!all('PRAGMA table_info(' + table + ')').some((v) => v.name === field.split(' ')[0]))
      db.exec('ALTER TABLE ' + table + ' ADD COLUMN ' + field)
  }
  db.exec('PRAGMA synchronous=FULL;PRAGMA busy_timeout=5000')
  tx(() => {
    db.exec(
      'CREATE TABLE IF NOT EXISTS store_state(k TEXT PRIMARY KEY,v TEXT NOT NULL) STRICT;' +
        'CREATE TABLE IF NOT EXISTS devices(key TEXT PRIMARY KEY,created INTEGER NOT NULL,seen INTEGER NOT NULL,member INTEGER UNIQUE REFERENCES members(id)) STRICT;' +
        'CREATE TABLE IF NOT EXISTS action_log(id INTEGER PRIMARY KEY,happened INTEGER NOT NULL,actor TEXT NOT NULL,verb TEXT NOT NULL,subject TEXT NOT NULL,detail TEXT NOT NULL) STRICT;' +
        'CREATE TABLE IF NOT EXISTS staff_sessions(token TEXT PRIMARY KEY,role TEXT NOT NULL,device TEXT NOT NULL,expires INTEGER NOT NULL,created INTEGER NOT NULL) STRICT;' +
        'CREATE TABLE IF NOT EXISTS stock_events(id INTEGER PRIMARY KEY,item INTEGER NOT NULL,quantity INTEGER,reason TEXT NOT NULL,happened INTEGER NOT NULL) STRICT;' +
        'CREATE TABLE IF NOT EXISTS tickets(order_id INTEGER PRIMARY KEY REFERENCES orders(id),device TEXT NOT NULL REFERENCES devices(key),request_id TEXT NOT NULL,request_hash TEXT NOT NULL,member INTEGER REFERENCES members(id),entered INTEGER NOT NULL,paid INTEGER,charged INTEGER NOT NULL,coupon INTEGER,points INTEGER NOT NULL,cancelled INTEGER,reason TEXT,updated INTEGER NOT NULL, UNIQUE(device,request_id)) STRICT;' +
        'CREATE TABLE IF NOT EXISTS order_events(id INTEGER PRIMARY KEY,order_id INTEGER NOT NULL REFERENCES orders(id),event TEXT NOT NULL,happened INTEGER NOT NULL,actor TEXT NOT NULL) STRICT;' +
        'CREATE TABLE IF NOT EXISTS table_help(id INTEGER PRIMARY KEY,order_id INTEGER NOT NULL REFERENCES orders(id),issue TEXT NOT NULL,created INTEGER NOT NULL,ack INTEGER,handled INTEGER) STRICT;CREATE UNIQUE INDEX IF NOT EXISTS active_help ON table_help(order_id) WHERE handled IS NULL;' +
        'CREATE TABLE IF NOT EXISTS recovery(id INTEGER PRIMARY KEY,keyhash TEXT UNIQUE NOT NULL,member INTEGER NOT NULL REFERENCES members(id),expires INTEGER NOT NULL) STRICT;' +
        'CREATE TABLE IF NOT EXISTS requests(key TEXT PRIMARY KEY,digest TEXT NOT NULL,response TEXT NOT NULL,created INTEGER NOT NULL) STRICT;' +
        'CREATE INDEX IF NOT EXISTS ticket_device ON tickets(device,order_id);CREATE INDEX IF NOT EXISTS event_order ON order_events(order_id);',
    )
    for (const [table, fields] of Object.entries({
      tickets: ['auto_ready INTEGER', 'restocked INTEGER NOT NULL DEFAULT 0'],
      menu_items: [
        'daily_limit INTEGER CHECK(daily_limit IS NULL OR daily_limit BETWEEN 0 AND 100000)',
        'stock INTEGER CHECK(stock IS NULL OR stock>=0)',
        'enabled INTEGER NOT NULL DEFAULT 1',
        'rank INTEGER NOT NULL DEFAULT 0',
      ],
      members: ['birth INTEGER NOT NULL DEFAULT 0', 'created INTEGER', 'last_seen INTEGER'],
      member_point_logs: [
        'reason TEXT',
        'paid_cents INTEGER',
        'spent INTEGER',
        'order_id INTEGER REFERENCES orders(id)',
      ],
      member_coupons: ['period TEXT', 'used_at INTEGER', 'reserved INTEGER'],
      ledger_entries: [
        'day TEXT',
        'goods TEXT',
        'quantity INTEGER',
        'unit TEXT',
        'source TEXT',
        'voided INTEGER',
        'why TEXT',
      ],
      reviews: [
        'customer_stars INTEGER',
        'sample INTEGER DEFAULT 0',
        'sent_at INTEGER',
        'created_at INTEGER',
        'stars INTEGER CHECK(stars BETWEEN 1 AND 5)',
      ],
    }))
      for (const f of fields) column(table, f)
    db.exec(
      'CREATE UNIQUE INDEX IF NOT EXISTS credit_order ON member_point_logs(order_id);CREATE UNIQUE INDEX IF NOT EXISTS coupon_period ON member_coupons(member_id,period);CREATE UNIQUE INDEX IF NOT EXISTS ledger_order ON ledger_entries(order_id);CREATE UNIQUE INDEX IF NOT EXISTS review_order ON reviews(order_id);CREATE INDEX IF NOT EXISTS act_day ON ledger_entries(day);',
    )
    db.exec(`CREATE TABLE IF NOT EXISTS club_passes(id INTEGER PRIMARY KEY,member INTEGER NOT NULL REFERENCES members(id),started INTEGER NOT NULL,expires INTEGER NOT NULL,price INTEGER NOT NULL,request TEXT NOT NULL UNIQUE) STRICT;
    CREATE INDEX IF NOT EXISTS active_pass ON club_passes(member,expires);
    CREATE UNIQUE INDEX IF NOT EXISTS starter_once ON member_point_logs(member_id) WHERE reason='入会赠分';`)
    for (const [k, v] of Object.entries({
      version: '1',
      open: '1',
      trial: '1',
      tables: '24',
      secret: random(32),
      tableKey: random(32),
      weather: '晴',
      initial: String(Date.now()),
    }))
      run('INSERT OR IGNORE INTO store_state VALUES(?,?)', k, v)
  })
  const get = (k) => one('SELECT v FROM store_state WHERE k=?', k)?.v
  const set = (k, v) => run('INSERT OR REPLACE INTO store_state(k,v) VALUES(?,?)', k, String(v))
  const audit = (actor, verb, id = '', detail = '') =>
    run(
      'INSERT INTO action_log(happened,actor,verb,subject,detail) VALUES(?,?,?,?,?)',
      Date.now(),
      actor,
      verb,
      String(id),
      String(detail).slice(0, 180),
    )
  const tableKey = (table) =>
    createHmac('sha256', get('tableKey'))
      .update('table:' + table)
      .digest('base64url')
      .slice(0, 20)
  const bump = () => run('UPDATE shop_settings SET version=version+1 WHERE id=1')
  function dailyUsage() {
    const start = Date.parse(day() + 'T00:00:00+08:00')
    return new Map(
      all(
        'SELECT l.menu_item_id id,sum(l.quantity) n FROM tickets t JOIN order_items l ON l.order_id=t.order_id WHERE t.entered>=? AND t.entered<? AND t.restocked=0 GROUP BY l.menu_item_id',
        start,
        start + 86400000,
      ).map((r) => [r.id, r.n]),
    )
  }
  const menu = () => {
    const used = dailyUsage()
    const settings = one('SELECT name,version FROM shop_settings WHERE id=1')
    const items = all(
      'SELECT id,name,category_id,description,price_cents,version,sold_out,stock,daily_limit,rank,(SELECT ai FROM dish_images WHERE item=menu_items.id) AS photo FROM menu_items WHERE deleted=0 AND enabled=1 ORDER BY category_id,rank DESC,id',
    )
    return {
      ...settings,
      open: get('open') === '1',
      trial: get('trial') === '1',
      auto: get('trial') === '1' && get('autoKitchen') === '1',
      tables: Number(get('tables')),
      categories: all('SELECT * FROM menu_categories ORDER BY id'),
      items: items.map((i) => {
        const committed = used.get(i.id) || 0
        const stock = i.daily_limit == null ? i.stock : Math.max(0, i.daily_limit - committed)
        return {
          ...i,
          stock,
          committed,
          manual: !!i.sold_out,
          sold_out: !!i.sold_out || stock === 0,
        }
      }),
    }
  }
  function edit(input) {
    const id = input.id || 0
    check(integer(id, 0))
    const old = id
      ? one('SELECT * FROM menu_items WHERE id=? AND deleted=0', id)
      : { description: '', category_id: 1, stock: null, sold_out: 0 }
    check(old, 'MISSING', 404)
    if (id) check(input.version === old.version, 'STALE', 409)
    const entry = { ...old, ...input }
    const name = text(entry.name, 28, 1),
      desc = text(entry.description, 100)
    check(complianceGuard(name, desc), 'WORDS')
    check(
      !one('SELECT id FROM menu_items WHERE name=? AND deleted=0 AND id<>?', name, id),
      'DUPLICATE',
    )
    check(
      [1, 2, 3, 4].includes(entry.category_id) &&
        integer(entry.price_cents, 1, 999999) &&
        [true, false, 0, 1].includes(entry.sold_out),
    )
    const daily = Object.hasOwn(input, 'daily_limit')
      ? input.daily_limit
      : Object.hasOwn(input, 'stock')
        ? null
        : (old.daily_limit ?? null)
    check(daily === null || integer(daily, 0, 100000))
    if (daily !== null) entry.stock = null
    check(entry.stock === null || integer(entry.stock, 0, 100000))
    const fields = [name, desc, entry.category_id, entry.price_cents, +entry.sold_out, entry.stock]
    if (id)
      run(
        'UPDATE menu_items SET name=?,description=?,category_id=?,price_cents=?,sold_out=?,stock=?,version=version+1,deleted=? WHERE id=?',
        ...fields,
        +(input.remove === true),
        id,
      )
    const key =
      id ||
      Number(
        run(
          'INSERT INTO menu_items(name,description,category_id,price_cents,sold_out,stock) VALUES(?,?,?,?,?,?)',
          ...fields,
        ).lastInsertRowid,
      )
    if (daily !== (old.daily_limit ?? null)) {
      run('UPDATE menu_items SET daily_limit=? WHERE id=?', daily, key)
      audit('owner', daily === null ? '取消每日备量' : '设置每日备量', key, String(daily ?? ''))
    }
    if (input.remove === true || input.photoData === null)
      run('DELETE FROM dish_images WHERE item=?', key)
    else if (input.photoData !== undefined) {
      const m =
        typeof input.photoData === 'string' &&
        /^data:image\/(jpeg|webp|png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(input.photoData)
      check(m && input.authorized === true && typeof input.ai === 'boolean', 'PHOTO')
      const bytes = Buffer.from(m[2], 'base64'),
        head = bytes.subarray(0, 12).toString('hex')
      check(
        bytes.length <= 2097152 &&
          bytes.length > 32 &&
          (m[1] === 'jpeg'
            ? head.startsWith('ffd8ff')
            : m[1] === 'png'
              ? head.startsWith('89504e470d0a1a0a')
              : head.startsWith('52494646') && head.endsWith('57454250')),
        'PHOTO',
      )
      run(
        'INSERT OR REPLACE INTO dish_images(item,mime,bytes,ai) VALUES(?,?,?,?)',
        key,
        'image/' + m[1],
        bytes,
        +input.ai,
      )
    }
    if (old.stock !== entry.stock)
      run(
        'INSERT INTO stock_events(item,quantity,reason,happened) VALUES(?,?,?,?)',
        key,
        entry.stock,
        '店主设置',
        Date.now(),
      )
    bump()
    audit(
      'owner',
      input.remove ? '移除菜品' : id ? '调整菜品' : '新增菜品',
      key,
      JSON.stringify({ name, price: entry.price_cents, stock: entry.stock, off: !!entry.sold_out }),
    )
    return key
  }
  const deviceMember = (device) =>
    one('SELECT member FROM devices WHERE key=?', device)?.member ?? null
  function grant(id, key, period = key, now = Date.now()) {
    const spec = offers[key]
    run(
      'INSERT OR IGNORE INTO member_coupons(member_id,value_cents,period,expires_at) VALUES(?,?,?,?)',
      id,
      spec.value,
      period,
      now + spec.days * 86400000,
    )
  }
  function welcome(id) {
    const added = run(
      "INSERT OR IGNORE INTO member_point_logs(member_id,delta,created_at,paid_cents,spent,reason) VALUES(?,?,?,0,0,'入会赠分')",
      id,
      startingPoints,
      Date.now(),
    )
    if (!added.changes) return
    run('UPDATE members SET points=points+? WHERE id=?', startingPoints, id)
    for (const k of ['duo', 'drink', 'welcome']) grant(id, k)
  }
  function backfill() {
    if (get('trial') !== '1' || get('starter150')) return
    tx(() => {
      for (const m of all(
        'SELECT id FROM members WHERE owner_account_id=1 AND created IS NOT NULL',
      ))
        welcome(m.id)
      set('starter150', '1')
    })
  }
  function member(id) {
    if (!id) return null
    const m = one('SELECT id,points,birth,consent,created FROM members WHERE id=?', id)
    if (!m) return null
    const period = day().slice(0, 7)
    if (m.birth === +period.slice(-2))
      run(
        'INSERT OR IGNORE INTO member_coupons(member_id,value_cents,period,expires_at) VALUES(?,500,?,?)',
        id,
        period,
        Date.UTC(+period.slice(0, 4), m.birth, 1) - 28800000,
      )
    const held = one(
      'SELECT coalesce(sum(points),0) AS v FROM tickets WHERE member=? AND cancelled IS NULL AND paid IS NULL',
      id,
    ).v
    return {
      ...m,
      held,
      available: m.points - held,
      pass:
        one(
          'SELECT id,started,expires,price FROM club_passes WHERE member=? ORDER BY expires DESC LIMIT 1',
          id,
        ) || null,
      coupons: all(
        "SELECT id,used_at,expires_at,value_cents,reserved,period FROM member_coupons WHERE member_id=? AND (period=? OR period IN ('welcome','drink','duo') OR period LIKE 'return:%' OR period LIKE 'pass:%') ORDER BY (used_at IS NULL) DESC,id DESC LIMIT 50",
        id,
        period,
      ).map(describeCoupon),
      code: ('000000' + id).slice(-6),
      coupon:
        one(
          'SELECT id,used_at,expires_at,value_cents,reserved FROM member_coupons WHERE member_id=? AND period=?',
          id,
          period,
        ) || null,
      log: all(
        'SELECT created_at,paid_cents,order_id,spent,delta,reason FROM member_point_logs WHERE member_id=? ORDER BY id DESC LIMIT 30',
        id,
      ),
      inbox: all(
        'SELECT message,created_at FROM reminder_logs WHERE member_id=? ORDER BY id DESC LIMIT 10',
        id,
      ),
    }
  }
  function quote(input, device) {
    const current = menu()
    check(current.open, 'CLOSED', 409)
    check(Array.isArray(input.items) && input.items.length > 0 && input.items.length <= 60)
    const requested = new Map()
    const items = input.items.map((line) => {
      check(line && integer(line.menu_item_id) && integer(line.quantity, 1, 99))
      const dish = current.items.find((v) => v.id === line.menu_item_id)
      check(dish && !dish.sold_out, 'SOLD', 409, { name: dish?.name })
      const qty = (requested.get(dish.id) || 0) + line.quantity
      requested.set(dish.id, qty)
      check(dish.stock === null || dish.stock >= qty, 'STOCK', 409, {
        name: dish.name,
        left: dish.stock,
      })
      const spec = line.spec ?? '标准',
        note = text(line.note ?? '', 50)
      check(
        spec === '标准' ||
          (hasSize(dish) && typeof spec === 'string' && Object.hasOwn(sizes, spec)),
      )
      check(complianceGuard(note) && clean(note) === note, 'NOTE')
      const price = unitPrice(dish, spec)
      check(line.price_cents === price && line.name === dish.name, 'PRICE', 409, {
        name: dish.name,
      })
      return {
        menu_item_id: dish.id,
        quantity: line.quantity,
        name: dish.name,
        note,
        spec,
        price_cents: price,
        subtotal_cents: price * line.quantity,
      }
    })
    check([...requested.values()].reduce((a, b) => a + b, 0) <= 150, 'LIMIT')
    const total = items.reduce((v, l) => v + l.subtotal_cents, 0)
    const card = member(deviceMember(device)),
      points = input.points ?? 0,
      coupon = input.coupon ?? 0
    check(
      integer(points, 0) && points % 100 === 0 && points <= (card?.available || 0),
      'POINTS',
      409,
    )
    const selected = card?.coupons.find((c) => c.id === coupon)
    check(
      integer(coupon, 0) &&
        (!coupon ||
          (selected &&
            !selected.used_at &&
            !selected.reserved &&
            selected.expires_at > Date.now() &&
            (selected.drinks ? drinkTotal(items, current.items) : total) >= selected.minimum)),
      'COUPON',
      409,
    )
    const charge = total - points - (selected?.value_cents || 0)
    check(charge > 0 && charge <= 9999999, 'TOTAL')
    return { items, total, points, coupon, charge, member: card?.id ?? null, requested }
  }
  return {
    db,
    one,
    run,
    all,
    tx,
    check,
    get,
    set,
    audit,
    tableKey,
    bump,
    menu,
    edit,
    member,
    welcome,
    grant,
    backfill,
    deviceMember,
    quote,
  }
}
