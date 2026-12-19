import { cookSeconds } from '../../shared/cooking.js'
import { check, text, hash, nonce, day, safeMatch, integer, clean } from './store.js'
import { complianceGuard } from '../../shared/compliance.js'
const next = { pending: 'preparing', preparing: 'ready', ready: 'completed' }
const columns =
  'o.id,o.table_no,o.mode,o.status,o.total_cents,o.created_at,o.scan_started_at,t.charged,t.paid,t.auto_ready,t.updated,t.points,t.coupon,t.cancelled,t.reason,t.entered,k.received_at,k.elapsed_ms,r.customer_stars,r.reply,r.content AS review,r.sent_at'
const core =
  ' FROM orders o JOIN tickets t ON o.id=t.order_id JOIN kitchen_tickets k ON k.order_id=o.id LEFT JOIN reviews r ON r.order_id=o.id '
const shape = (row) => ({
  mode: row.mode,
  table: row.table_no,
  charge: row.expected_cents,
  coupon: row.coupon ?? 0,
  points: row.points ?? 0,
  items: Array.isArray(row.items)
    ? row.items.map((i) => [
        i?.menu_item_id,
        i?.name,
        i?.spec,
        i?.price_cents,
        i?.note,
        i?.quantity,
      ])
    : [],
})
export function orderTools(store) {
  const { one, run, all, tx, quote, tableKey, get, audit, bump, deviceMember } = store
  function expand(row, access) {
    if (!row) return null
    const kitchen = access === 'kitchen'
    const items = all(
      'SELECT menu_item_id,name,spec,note,quantity,price_cents,subtotal_cents FROM order_items WHERE order_id=? ORDER BY id',
      row.id,
    )
    const events = all(
      'SELECT event,happened FROM order_events WHERE order_id=? ORDER BY id',
      row.id,
    )
    const help = one(
      'SELECT id,issue,created,ack,handled FROM table_help WHERE order_id=? ORDER BY id DESC LIMIT 1',
      row.id,
    )
    const result = {
      ...row,
      help: help ?? null,
      stage: row.cancelled ? (row.paid ? 'refunded' : 'cancelled') : row.status,
      items,
      events,
      pickup: 'T' + String(row.id).padStart(4, '0'),
    }
    if (kitchen)
      for (const k of ['review', 'customer_stars', 'reply', 'sent_at', 'points', 'coupon'])
        delete result[k]
    return result
  }
  function read(id, role = 'owner', device = '') {
    const row = one(
      'SELECT ' + columns + core + 'WHERE o.id=?' + (role === 'guest' ? ' AND t.device=?' : ''),
      id,
      ...(role === 'guest' ? [device] : []),
    )
    check(row, 'MISSING', 404)
    return expand(row, role)
  }
  function list(role, device) {
    const guest = role === 'guest'
    const rows = all(
      'SELECT ' +
        columns +
        core +
        (guest ? 'WHERE t.device=? ' : '') +
        'ORDER BY CASE WHEN EXISTS (SELECT 1 FROM table_help h WHERE h.order_id=o.id AND h.handled IS NULL) THEN -1 WHEN t.cancelled IS NULL AND o.status<>? THEN 0 ELSE 1 END,o.id DESC LIMIT ' +
        (guest ? '40' : '300'),
      ...(guest ? [device] : []),
      'completed',
    )
    return rows.map((row) => expand(row, role))
  }
  const event = (id, verb, by, now = Date.now()) => {
    run(
      'INSERT INTO order_events(order_id,event,happened,actor) VALUES(?,?,?,?)',
      id,
      verb,
      now,
      by,
    )
    run('UPDATE tickets SET updated=? WHERE order_id=?', now, id)
    if (by !== 'guest') audit(by, verb, id)
  }
  function stockDelta(id, qty, reason, always = false) {
    const item = one('SELECT stock,daily_limit FROM menu_items WHERE id=?', id)
    if (item.daily_limit != null) {
      run('UPDATE menu_items SET version=version+1 WHERE id=?', id)
      return true
    }
    if (item.stock == null) return false
    if (
      always &&
      !one(
        'SELECT 1 AS ok FROM stock_events WHERE item=? AND reason=?',
        id,
        '预留 ' + reason.split(' ')[1],
      )
    )
      return false
    const stock = item.stock + qty
    check(stock >= 0, 'STOCK', 409)
    run('UPDATE menu_items SET stock=?,version=version+1 WHERE id=?', stock, id)
    run(
      'INSERT INTO stock_events(item,quantity,reason,happened) VALUES(?,?,?,?)',
      id,
      stock,
      reason,
      Date.now(),
    )
    return true
  }
  function create(input, device, requireTable = false) {
    return tx(() => {
      const key = nonce(input.request_id),
        digest = hash(JSON.stringify(shape(input)))
      const existing = one(
        'SELECT order_id,request_hash FROM tickets WHERE device=? AND request_id=?',
        device,
        key,
      )
      if (existing) {
        check(existing.request_hash === digest, 'REUSED', 409)
        return { order: read(existing.order_id, 'guest', device), replayed: true }
      }
      const table = text(input.table_no, 4, 1)
      check(
        /^[0-9]{1,3}$/.test(table) &&
          integer(Number(table), 1, +get('tables')) &&
          ['takeaway', 'dine_in'].includes(input.mode),
        'TABLE',
      )
      if (requireTable) check(safeMatch(input.table_key, tableKey(table)), 'TABLE_KEY', 403)
      const q = quote(input, device)
      check(q.charge === input.expected_cents, 'PRICE', 409)
      const pending = one(
        "SELECT count(*) n FROM tickets t JOIN orders o ON o.id=t.order_id WHERE t.device=? AND t.cancelled IS NULL AND t.paid IS NULL AND o.status IN ('pending','preparing','ready')",
        device,
      ).n
      check(pending < 5, 'PENDING_LIMIT', 429)
      const now = Date.now()
      const scan = integer(input.scan_started_at, now - 86400000, now + 30000)
        ? Math.min(now, input.scan_started_at)
        : now
      const id = Number(
        run(
          'INSERT INTO orders(owner_account_id,table_no,mode,total_cents,scan_started_at,created_at) VALUES(1,?,?,?,?,?)',
          table,
          input.mode,
          q.total,
          scan,
          now,
        ).lastInsertRowid,
      )
      run(
        'INSERT INTO tickets(order_id,device,request_id,request_hash,member,entered,charged,coupon,points,updated) VALUES(?,?,?,?,?,?,?,?,?,?)',
        id,
        device,
        key,
        digest,
        q.member,
        now,
        q.charge,
        q.coupon || null,
        q.points,
        now,
      )
      if (q.coupon)
        check(
          run(
            'UPDATE member_coupons SET reserved=? WHERE id=? AND member_id=? AND used_at IS NULL AND reserved IS NULL',
            id,
            q.coupon,
            q.member,
          ).changes,
          'COUPON',
          409,
        )
      let changed = false
      for (const [item, qty] of q.requested)
        changed = stockDelta(item, -qty, '预留 ' + id) || changed
      if (changed) bump()
      for (const l of q.items)
        run(
          'INSERT INTO order_items(order_id,menu_item_id,name,spec,note,quantity,price_cents,subtotal_cents) VALUES(?,?,?,?,?,?,?,?)',
          id,
          l.menu_item_id,
          l.name,
          l.spec,
          l.note,
          l.quantity,
          l.price_cents,
          l.subtotal_cents,
        )
      const received = Date.now()
      run(
        'INSERT INTO kitchen_tickets(order_id,received_at,elapsed_ms) VALUES(?,?,?)',
        id,
        received,
        received - now,
      )
      event(id, 'pending', 'guest', received)
      if (get('trial') === '1' && get('autoKitchen') === '1') {
        run("UPDATE orders SET status='preparing' WHERE id=?", id)
        run(
          'UPDATE tickets SET auto_ready=? WHERE order_id=?',
          received + 1000 * cookSeconds(q.items, store.menu().items),
          id,
        )
        event(id, 'preparing', 'auto', received)
      }
      return { order: read(id, 'guest', device), replayed: false, changed }
    })
  }
  function act(id, input, role, device) {
    return tx(() => apply(id, input, role, device))
  }
  function apply(id, input, role, device) {
    const row = read(id, role, device),
      t = one('SELECT member,points,coupon,charged FROM tickets WHERE order_id=?', id)
    const { action } = input,
      now = Date.now()
    check(!row.cancelled, 'STATE', 409)
    if (role === 'guest')
      check(action === 'cancel' && row.stage === 'pending' && !row.paid, 'STATE', 409)
    if (role === 'kitchen')
      check(['preparing', 'ready', 'completed'].includes(action), 'ACCESS', 403)
    let changed = false
    if (action === 'paid') {
      check(role === 'owner', 'ACCESS', 403)
      check(!row.paid && t.charged === input.cents && input.confirm === true, 'RECEIPT', 409)
      check(
        run('UPDATE tickets SET paid=? WHERE order_id=? AND paid IS NULL', now, id).changes,
        'RECEIPT',
        409,
      )
      if (t.member) {
        const active = one(
          'SELECT 1 FROM club_passes WHERE member=? AND started<=? AND expires>?',
          t.member,
          now,
          now,
        )
        const delta = Math.floor(t.charged / 100) * (active ? 2 : 1) - t.points
        if (t.coupon)
          check(
            run(
              'UPDATE member_coupons SET used_at=?,reserved=NULL WHERE id=? AND reserved=? AND used_at IS NULL',
              now,
              t.coupon,
              id,
            ).changes,
            'COUPON',
            409,
          )
        check(
          run(
            'UPDATE members SET points=points+?,last_seen=? WHERE id=? AND points>=?',
            delta,
            now,
            t.member,
            t.points,
          ).changes,
          'POINTS',
          409,
        )
        run(
          'INSERT INTO member_point_logs(member_id,delta,created_at,paid_cents,spent,order_id) VALUES(?,?,?,?,?,?)',
          t.member,
          delta,
          now,
          t.charged,
          t.points,
          id,
        )
      }
      const bowls = Number(
        one(
          'SELECT coalesce(sum(l.quantity),0) n FROM order_items l JOIN menu_items d ON l.menu_item_id=d.id WHERE l.order_id=? AND d.category_id<=2',
          id,
        ).n,
      )
      run(
        "INSERT INTO ledger_entries(owner_account_id,order_id,amount_cents,created_at,day,goods,quantity,unit,source) VALUES(1,?,?,?,?,?,?,?,'sale')",
        id,
        t.charged,
        now,
        day(now),
        row.pickup +
          ' · ' +
          row.items
            .map((l) => l.name + '×' + l.quantity)
            .join('、')
            .slice(0, 160),
        bowls || 1,
        bowls ? '碗' : '单',
      )
    } else if (action === 'cancel' || action === 'refund') {
      if (action === 'refund') {
        check(
          role === 'owner' && row.paid && input.confirm === true && input.cents === t.charged,
          'RECEIPT',
          409,
        )
        if (t.member) {
          const log = one('SELECT * FROM member_point_logs WHERE order_id=?', id)
          const held = store.member(t.member).held
          check(
            log &&
              run(
                'UPDATE members SET points=points-? WHERE id=? AND points-?>=?',
                log.delta,
                t.member,
                log.delta,
                held,
              ).changes,
            'SPENT',
            409,
          )
          run(
            'INSERT INTO member_point_logs(member_id,delta,created_at,paid_cents,spent) VALUES(?,?,?,?,?)',
            t.member,
            -log.delta,
            now,
            -t.charged,
            -t.points,
          )
          if (t.coupon) run('UPDATE member_coupons SET used_at=NULL WHERE id=?', t.coupon)
        }
        const sale = one('SELECT * FROM ledger_entries WHERE order_id=?', id)
        run(
          "INSERT INTO ledger_entries(owner_account_id,amount_cents,created_at,day,goods,quantity,unit,source,why) VALUES(1,?,?,?,?,?,?,'refund',?)",
          -t.charged,
          now,
          day(now),
          row.pickup + ' · 原单退款',
          sale.quantity,
          sale.unit,
          '线下已退',
        )
      } else {
        check(!row.paid, 'PAID', 409)
        if (t.coupon)
          run('UPDATE member_coupons SET reserved=NULL WHERE id=? AND reserved=?', t.coupon, id)
      }
      const reason = clean(text(input.reason, 50, 1))
      check(complianceGuard(reason), 'NOTE')
      run('UPDATE tickets SET cancelled=?,reason=? WHERE order_id=?', now, reason, id)
      run('UPDATE table_help SET handled=? WHERE order_id=? AND handled IS NULL', now, id)
      if (row.status === 'pending' || (role === 'owner' && input.restock === true)) {
        run('UPDATE tickets SET restocked=1 WHERE order_id=?', id)
        const counts = new Map()
        for (const l of row.items)
          counts.set(l.menu_item_id, (counts.get(l.menu_item_id) || 0) + l.quantity)
        for (const [item, qty] of counts)
          changed = stockDelta(item, qty, '退回 ' + id, true) || changed
        if (changed) bump()
      }
    } else {
      check(Object.hasOwn(next, row.status) && next[row.status] === action, 'STATE', 409)
      if (action === 'completed') check(row.paid, 'UNPAID', 409)
      run('UPDATE orders SET status=? WHERE id=?', action, id)
    }
    event(id, action, role, now)
    return { order: read(id, role, device), changed }
  }
  function finishDue(now = Date.now()) {
    const due = all(
      "SELECT t.order_id id FROM tickets t JOIN orders o ON o.id=t.order_id WHERE t.auto_ready<=? AND t.cancelled IS NULL AND o.status='preparing'",
      now,
    )
    if (!due.length) return []
    return tx(() =>
      due.map(({ id }) => {
        run("UPDATE orders SET status='ready' WHERE id=?", id)
        event(id, 'ready', 'auto', now)
        return id
      }),
    )
  }
  function pickup(id, input, device) {
    return tx(() => {
      const row = read(id, 'guest', device)
      check(row.auto_ready && get('trial') === '1', 'ACCESS', 403)
      if (row.stage === 'completed') return row
      check(row.stage === 'ready', 'STATE', 409)
      if (!row.paid) {
        check(input.simulate === true && input.cents === row.charged, 'RECEIPT', 409)
        apply(id, { action: 'paid', cents: row.charged, confirm: true }, 'owner', device)
        audit('guest', '试用模拟收款', id)
      }
      return apply(id, { action: 'completed' }, 'kitchen', device).order
    })
  }
  function review(id, input, device) {
    const row = read(id, 'guest', device)
    check(row.stage === 'completed' && !row.review, 'STATE', 409)
    const content = clean(text(input.content, 200, 1))
    check(complianceGuard(content) && integer(input.stars, 1, 5), 'WORDS')
    run(
      'INSERT INTO reviews(order_id,content,customer_stars,stars,created_at) VALUES(?,?,?,?,?)',
      id,
      content,
      input.stars,
      input.stars,
      Date.now(),
    )
    return read(id, 'guest', device)
  }
  function call(id, device, issue) {
    return tx(() => {
      const row = read(id, 'guest', device),
        now = Date.now()
      check(!row.cancelled && row.created_at > now - 86400000, 'STATE', 409)
      const kinds =
        row.stage === 'completed'
          ? ['评价沟通', '核对账单']
          : ['需要餐具', '查看进度', '核对备注', '到桌收款', '其他帮助']
      check(kinds.includes(issue))
      const last = row.help
      check(!last || last.handled, 'HELP_OPEN', 409)
      check(!last || last.created < now - 45000, 'HELP_RATE', 429)
      run('INSERT INTO table_help(order_id,issue,created) VALUES(?,?,?)', id, issue, now)
      return read(id, 'guest', device)
    })
  }
  function handle(id, role, request, done) {
    return tx(() => {
      check(['owner', 'kitchen'].includes(role), 'ACCESS', 403)
      check(integer(request) && typeof done === 'boolean')
      const now = Date.now(),
        row = one(
          'SELECT * FROM table_help WHERE id=? AND order_id=? AND handled IS NULL',
          request,
          id,
        )
      check(row && !!row.ack === done, 'STATE', 409)
      if (done) run('UPDATE table_help SET handled=? WHERE id=?', now, request)
      else run('UPDATE table_help SET ack=? WHERE id=?', now, request)
      audit(role, done ? '已处理呼叫' : '响应呼叫', id, row.issue)
      return read(id, role)
    })
  }
  return { create, list, read, act, review, call, handle, finishDue, pickup }
}
