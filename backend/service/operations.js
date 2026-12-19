import { day, plus, validDay, integer, check, hash, nonce, random, text } from './store.js'
import { passCost, visitOffers } from '../../shared/club.js'
import { classify } from '../Reviews.js'
import { parse, parseMany } from './entry.js'
import { complianceGuard } from '../../shared/compliance.js'
import { fold, monthly as summarize, forecast, weatherFactors } from '../../shared/reports.js'
const share = (n, d) => (d ? Math.round((n * 1000) / d) / 10 : 0)
export function operations(s) {
  const { get, set, run, one, all, tx, member, deviceMember, menu, audit } = s
  function dashboard(d = day()) {
    const date = validDay(d)
    const start = plus(date, -6)
    const entries = all(
      'SELECT id,order_id,amount_cents,created_at,day,goods,quantity,unit,source,voided,why FROM ledger_entries WHERE owner_account_id=1 AND day BETWEEN ? AND ? ORDER BY id DESC',
      start,
      date,
    )
    const rows = Array.from({ length: 7 }, (_, i) => {
      const dt = plus(start, i)
      return { day: dt, ...fold(entries.filter((x) => x.day === dt)) }
    })
    const items = all(
      'SELECT l.name,sum(l.quantity) units,sum(l.subtotal_cents) total FROM order_items l JOIN tickets t ON t.order_id=l.order_id JOIN ledger_entries e ON e.order_id=l.order_id WHERE t.paid IS NOT NULL AND t.cancelled IS NULL AND e.day=? GROUP BY l.name ORDER BY units DESC,total DESC,l.name',
      date,
    )
    for (const e of entries) {
      if (
        e.day !== date ||
        e.voided ||
        e.amount_cents <= 0 ||
        !['manual', 'demo'].includes(e.source) ||
        e.unit === '笔'
      )
        continue
      let item = items.find((i) => i.name === e.goods)
      if (!item) {
        item = { name: e.goods, units: 0, total: 0 }
        items.push(item)
      }
      item.units += e.quantity
      item.total += e.amount_cents
    }
    items.sort((a, b) => b.units - a.units || b.total - a.total)
    const queue = one(
      "SELECT count(*) active,coalesce(sum(CASE WHEN status='pending' THEN 1 ELSE 0 END),0) waiting,coalesce(sum(CASE WHEN paid IS NULL THEN charged ELSE 0 END),0) due FROM orders o JOIN tickets t ON o.id=t.order_id WHERE t.cancelled IS NULL AND o.status<>'completed'",
    )
    const inactive = menu()
      .items.filter((i) => i.sold_out || (i.stock != null && i.stock < 5))
      .map((i) => ({ id: i.id, name: i.name, stock: i.stock, sold_out: i.sold_out }))
    const alerts = all(
      'SELECT stars,customer_stars,content FROM reviews WHERE sent_at IS NULL',
    ).filter((v) =>
      (v.stars ?? v.customer_stars) !== null
        ? (v.stars ?? v.customer_stars) <= 2
        : classify(v.content) === '差评',
    ).length
    return {
      today: day(),
      day: date,
      start,
      entries,
      rows,
      week: fold(entries),
      daily: rows[6],
      items,
      queue,
      inactive,
      alerts,
    }
  }
  function range(a, b) {
    const from = validDay(a),
      to = validDay(b)
    check(to >= from && plus(from, 365) >= to)
    const raw = one(
      "SELECT coalesce(sum(CASE WHEN amount_cents>0 THEN amount_cents ELSE 0 END),0) income,coalesce(sum(CASE WHEN source='refund' THEN -amount_cents ELSE 0 END),0) refund,coalesce(sum(CASE WHEN amount_cents<0 AND source<>'refund' THEN -amount_cents ELSE 0 END),0) cost,coalesce(sum(amount_cents),0) net,coalesce(sum(CASE WHEN source='sale' THEN 1 ELSE 0 END),0) orders FROM ledger_entries WHERE owner_account_id=1 AND day BETWEEN ? AND ? AND voided IS NULL",
      from,
      to,
    )
    const items = all(
      'SELECT l.name,sum(l.quantity) units FROM order_items l JOIN tickets t ON t.order_id=l.order_id JOIN ledger_entries e ON e.order_id=l.order_id WHERE t.paid IS NOT NULL AND t.cancelled IS NULL AND e.day BETWEEN ? AND ? GROUP BY l.name ORDER BY units DESC,l.name LIMIT 3',
      from,
      to,
    )
    return { ...raw, from, to, items }
  }
  function salesFor(name, a, b) {
    const from = validDay(a),
      to = validDay(b)
    check(to >= from && plus(from, 365) >= to)
    // Discounts are recorded once on the receipt, never apportioned to arbitrary dishes.
    const sale = one(
      'SELECT COALESCE(sum(l.quantity),0) units,COALESCE(sum(l.subtotal_cents),0) total FROM order_items l JOIN tickets t ON t.order_id=l.order_id JOIN ledger_entries e ON e.order_id=l.order_id WHERE t.paid IS NOT NULL AND t.cancelled IS NULL AND e.day BETWEEN ? AND ? AND l.name=?',
      from,
      to,
      name,
    )
    const manual = one(
      "SELECT COALESCE(sum(quantity),0) units,COALESCE(sum(amount_cents),0) total FROM ledger_entries WHERE source IN ('manual','demo') AND owner_account_id=1 AND day BETWEEN ? AND ? AND goods=? AND voided IS NULL AND amount_cents>0",
      from,
      to,
      name,
    )
    return {
      units: sale.units + manual.units,
      manual: manual.units,
      tag: sale.total,
      extra: manual.total,
    }
  }
  function prep(d = day(), weather = get('weather')) {
    check(Object.hasOwn(weatherFactors, weather))
    const report = dashboard(d)
    const sales = all(
      "SELECT e.day, l.name goods,sum(l.quantity) quantity FROM order_items l JOIN ledger_entries e ON e.order_id=l.order_id WHERE e.source='sale' AND e.day BETWEEN ? AND ? AND e.voided IS NULL AND NOT EXISTS (SELECT 1 FROM tickets t WHERE t.order_id=l.order_id AND t.cancelled IS NOT NULL) GROUP BY e.day,l.name",
      report.start,
      report.day,
    )
    return forecast(menu().items, report.entries, sales, report.day, weather)
  }
  function monthly(d = day()) {
    const end = validDay(d)
    return summarize(
      all(
        'SELECT day,source,quantity,unit,amount_cents,voided FROM ledger_entries WHERE owner_account_id=1 AND day BETWEEN ? AND ?',
        plus(end, -29),
        end,
      ),
      end,
    )
  }
  function ledger(input) {
    return tx(() => {
      const raw = text(input.text, 600, 1)
      if (input.many === true) {
        const key = input.confirm ? 'batch:' + nonce(input.key) : null
        const digest = hash(JSON.stringify([raw, input.confirm]))
        const saved = key && one('SELECT * FROM requests WHERE key=?', key)
        if (saved) {
          check(saved.digest === digest, 'REUSED', 409)
          return JSON.parse(saved.response)
        }
        const rows = parseMany(raw, menu().items)
        check(
          rows?.every((x) => complianceGuard(x.goods)),
          'PARSE',
        )
        if (!key) return rows
        check(
          Array.isArray(input.confirm) &&
            input.confirm.length === rows.length &&
            rows.every((r, i) => Object.keys(r).every((k) => input.confirm[i]?.[k] === r[k])),
          'PRICE',
          409,
        )
        const now = Date.now()
        const ids = rows.map((x) =>
          Number(
            run(
              "INSERT INTO ledger_entries(owner_account_id,amount_cents,created_at,day,goods,quantity,unit,source) VALUES(1,?,?,?,?,?,?,'manual')",
              x.amount_cents,
              now,
              day(now),
              x.goods,
              x.quantity,
              x.unit,
            ).lastInsertRowid,
          ),
        )
        const answer = { ids, id: ids[0], day: day(now) }
        run('INSERT INTO requests VALUES(?,?,?,?)', key, digest, JSON.stringify(answer), now)
        audit('owner', '批量入账', ids[0], ids.length)
        return answer
      }
      const x = parse(raw, menu().items)
      check(x && complianceGuard(x.goods), 'PARSE')
      if (!input.confirm) return x
      const key = 'entry:' + nonce(input.key),
        digest = hash(JSON.stringify([raw, input.confirm]))
      const saved = one('SELECT * FROM requests WHERE key=?', key)
      if (saved) {
        check(saved.digest === digest, 'REUSED', 409)
        return JSON.parse(saved.response)
      }
      check(
        Object.keys(x).every((k) => input.confirm[k] === x[k]),
        'PRICE',
        409,
      )
      const id = Number(
        run(
          "INSERT INTO ledger_entries(owner_account_id,amount_cents,created_at,day,goods,quantity,unit,source) VALUES(1,?,?,?,?,?,?,'manual')",
          x.amount_cents,
          Date.now(),
          day(),
          x.goods,
          x.quantity,
          x.unit,
        ).lastInsertRowid,
      )
      const answer = { ...x, id }
      run('INSERT INTO requests VALUES(?,?,?,?)', key, digest, JSON.stringify(answer), Date.now())
      audit('owner', '手动入账', id)
      return answer
    })
  }
  function voidEntry(id, why) {
    const reason = text(why, 60, 1)
    check(complianceGuard(reason), 'WORDS')
    check(
      run(
        "UPDATE ledger_entries SET voided=?,why=? WHERE id=? AND source='manual' AND voided IS NULL AND owner_account_id=1",
        Date.now(),
        reason,
        id,
      ).changes,
      'STATE',
      409,
    )
    audit('owner', '作废手记', id)
  }
  function members(days = 0) {
    check([0, 7, 30].includes(days))
    const start = days ? Date.parse(plus(day(), 1 - days) + 'T00:00:00+08:00') : 0
    const list = all(
      `SELECT m.id,m.created,m.consent,m.points,(SELECT max(expires) FROM club_passes WHERE member=m.id) passUntil,max(t.paid) last_seen,count(t.order_id) visits,coalesce(sum(t.charged),0) spent,
      (SELECT max(created_at) FROM reminder_logs r WHERE r.member_id=m.id) reminded,
      EXISTS(SELECT 1 FROM member_coupons c WHERE c.member_id=m.id AND c.period LIKE 'return:%' AND (substr(c.period,1,17)=? OR (c.used_at IS NULL AND (c.expires_at>? OR c.reserved IS NOT NULL)))) issued
      FROM members m LEFT JOIN tickets t ON t.member=m.id AND t.paid>=? AND t.cancelled IS NULL WHERE m.owner_account_id=1 GROUP BY m.id ORDER BY m.id DESC`,
      'return:' + day(),
      Date.now(),
      start,
    )
    const buyers = list.filter((x) => x.visits > 0).length,
      repeat = list.filter((x) => x.visits >= 2).length
    const coupons = one(
      `SELECT count(*) issued, count(used_at) redeemed, coalesce(sum(CASE WHEN used_at IS NOT NULL THEN value_cents ELSE 0 END),0) savings FROM member_coupons WHERE period IS NOT NULL`,
    )
    return {
      list,
      total: list.length,
      buyers,
      repeat,
      rate: share(repeat, buyers),
      consented: list.filter((x) => x.consent).length,
      coupons,
      days,
    }
  }
  function issue(id, choice = 'return') {
    check(visitOffers.includes(choice))
    return tx(() => {
      const card = member(id)
      check(card?.consent === 1, 'NO_CONSENT', 403)
      const now = Date.now()
      check(
        !card.coupons.some(
          (c) =>
            c.period.startsWith('return:' + day()) ||
            (c.period.startsWith('return:') && !c.used_at && (c.expires_at > now || c.reserved)),
        ),
        'ISSUED',
        409,
      )
      s.grant(id, choice, 'return:' + day() + ':' + choice, now)
      audit('owner', '发放回访券', id)
      return { issued: true }
    })
  }
  function join(device, body) {
    check(!deviceMember(device), 'JOINED', 409)
    const { birth = 0, consent = false } = body
    check(integer(birth, 0, 12) && typeof consent === 'boolean')
    const id = Number(
      run(
        "INSERT INTO members(owner_account_id,name,birth,consent,created) VALUES(1,'街坊',?,?,?)",
        birth,
        +consent,
        Date.now(),
      ).lastInsertRowid,
    )
    check(run('UPDATE devices SET member=? WHERE key=?', id, device).changes, 'DEVICE', 403)
    s.welcome(id)
    return id
  }
  function enroll(device, body) {
    return tx(() => member(join(device, body)))
  }
  function purchase(device, body) {
    return tx(() => {
      check(get('trial') === '1', 'ACCESS', 403)
      check(body.confirm === true && body.price === passCost, 'RECEIPT', 409)
      const key = nonce(body.request_id)
      const previous = one('SELECT member FROM club_passes WHERE request=?', key)
      const linked = deviceMember(device)
      if (previous) {
        check(previous.member === linked, 'ACCESS', 403)
        return member(linked)
      }
      check((linked ?? 0) === body.member, 'STALE', 409)
      const id = linked || join(device, body),
        now = Date.now()
      check(
        !one('SELECT 1 FROM club_passes WHERE member=? AND expires>?', id, now),
        'ACTIVE_PASS',
        409,
      )
      const pass = Number(
        run(
          'INSERT INTO club_passes(member,started,expires,price,request) VALUES(?,?,?,?,?)',
          id,
          now,
          now + 30 * 86400000,
          passCost,
          key,
        ).lastInsertRowid,
      )
      for (const [i, k] of ['daily', 'daily', 'feast', 'feast'].entries())
        s.grant(id, k, 'pass:' + pass + ':' + k + ':' + i, now)
      audit('guest', '试用购买常客月卡', id, '模拟实付 9.90 元，不计入餐饮收入')
      return member(id)
    })
  }
  function consent(device, on) {
    check(typeof on === 'boolean')
    const id = deviceMember(device)
    check(id, 'MEMBER', 403)
    run('UPDATE members SET consent=? WHERE id=?', +on, id)
    return member(id)
  }
  function transfer(device, code) {
    return tx(() => {
      const now = Date.now(),
        current = deviceMember(device)
      run('DELETE FROM recovery WHERE expires<=?', now)
      if (!code) {
        check(current, 'MEMBER', 403)
        const pass = random(16)
        run('DELETE FROM recovery WHERE member=?', current)
        run(
          'INSERT INTO recovery(keyhash,member,expires) VALUES(?,?,?)',
          hash(pass),
          current,
          now + 300000,
        )
        return { code: pass, expires: now + 300000 }
      }
      check(!current, 'JOINED', 409)
      const record = one(
        'SELECT member FROM recovery WHERE keyhash=? AND expires>?',
        hash(text(code, 40, 10)),
        now,
      )
      check(record, 'EXPIRED', 403)
      check(
        !one(
          'SELECT 1 FROM tickets WHERE member=? AND paid IS NULL AND cancelled IS NULL',
          record.member,
        ),
        'ACTIVE',
        409,
      )
      run('UPDATE devices SET member=NULL WHERE member=?', record.member)
      run('UPDATE devices SET member=? WHERE key=?', record.member, device)
      run('DELETE FROM recovery WHERE member=?', record.member)
      return member(record.member)
    })
  }
  function remind(id) {
    return tx(() => {
      const card = member(id)
      check(card?.consent === 1, 'NO_CONSENT', 403)
      check(!card.inbox.length || card.inbox[0].created_at < Date.now() - 86400000, 'WAIT', 409)
      const msg =
        '街坊，路过陶仙居时，欢迎来吃碗热面。' +
        (card.coupon && !card.coupon.used_at && !card.coupon.reserved ? '本月生日券还可使用。' : '')
      run(
        'INSERT INTO reminder_logs(member_id,created_at,message) VALUES(?,?,?)',
        id,
        Date.now(),
        msg,
      )
      audit('owner', '站内提醒', id)
      return { sent: true }
    })
  }
  return {
    dashboard,
    monthly,
    range,
    salesFor,
    prep,
    ledger,
    voidEntry,
    members,
    enroll,
    purchase,
    issue,
    consent,
    remind,
    transfer,
  }
}
