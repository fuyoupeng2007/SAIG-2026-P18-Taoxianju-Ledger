import { randomInt, scryptSync } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import { createServer } from 'node:http'
import { check, hash, random, safeMatch, text } from './store.js'

export const privateAddress = (a) =>
  typeof a === 'string' && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[0-1])\.)\d/.test(a)
export function networks() {
  return Object.entries(networkInterfaces()).flatMap(([name, rows]) =>
    /vmware|virtual|vEthernet|VPN|clash|hyper-v|docker|tunnel|loopback|tailscale|wsl/i.test(name)
      ? []
      : rows
          .filter((r) => !r.internal && r.family === 'IPv4' && privateAddress(r.address))
          .map((r) => ({ name, ip: r.address })),
  )
}
export function listeners(app, port = 8006, loopback = '127.0.0.1') {
  if (!['127.0.0.1', '127.0.0.2'].includes(loopback)) throw Error('LOOPBACK')
  let listener, ip
  const host = createServer(app)
  const listen = (server, address) =>
    new Promise((resolve, reject) => {
      const error = (e) => reject(e)
      server.once('error', error).listen(port, address, () => {
        server.removeListener('error', error)
        resolve()
      })
    })
  const off = () => {
    if (listener) {
      listener.close()
      listener.closeAllConnections()
    }
    listener = undefined
    ip = undefined
  }
  const on = async (address) => {
    check(
      networks().some((n) => n.ip === address),
      'NETWORK',
      409,
    )
    if (ip === address) return
    check(!listener, 'LAN_ALREADY', 409)
    const active = (listener = createServer(app))
    try {
      await listen(active, address)
      if (active !== listener) {
        active.close()
        return
      }
      ip = address
    } catch {
      if (active === listener) off()
      check(false, 'NETWORK', 409)
    }
  }
  return {
    host,
    loopback,
    port,
    ip: () => ip,
    off,
    on,
    start: () => listen(host, loopback),
    close: () => {
      off()
      host.close()
      host.closeAllConnections()
    },
  }
}
export function policy(network) {
  return (req, res, next) => {
    const address = req.socket.localAddress,
      remote = req.socket.remoteAddress,
      via = req.get('Host')
    req.local = address === network.loopback && ['127.0.0.1', '127.0.0.2'].includes(remote)
    const hosts = req.local
      ? ['localhost:' + network.port, network.loopback + ':' + network.port]
      : [network.ip() + ':' + network.port]
    if (
      !hosts.includes(via) ||
      (!req.local && (!network.ip() || address !== network.ip() || !privateAddress(remote))) ||
      (req.get('Origin') && req.get('Origin') !== 'http://' + via)
    )
      return res.status(403).json({ code: 'ORIGIN' })
    res.set({
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Permissions-Policy': 'microphone=(self), camera=(self), geolocation=()',
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self' blob:; worker-src 'self' blob:; connect-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    })
    next()
  }
}
export function access(s) {
  const { run, one, all, get, set, audit } = s
  const pairs = new Map(),
    buckets = new Map()
  const now = Date.now()
  run('DELETE FROM staff_sessions WHERE expires<=?', now)
  run('DELETE FROM recovery WHERE expires<=?', now)
  run(
    'DELETE FROM devices WHERE member IS NULL AND seen<? AND key NOT IN (SELECT device FROM tickets)',
    now - 2592000000,
  )
  function throttle(key, max, period = 60000) {
    let b = buckets.get(key),
      time = Date.now()
    if (!b || b.until < time) {
      b = { count: 0, until: time + period }
      buckets.set(key, b)
    }
    check(++b.count <= max, 'RATE', 429)
    if (buckets.size > 2000) for (const [k, x] of buckets) if (x.until < time) buckets.delete(k)
  }
  const options = { httpOnly: true, path: '/', sameSite: 'strict' }
  // Each book keeps its own browser identity. Recognize a pre-1.0.2 cookie only
  // when its digest is already in this book, and rotate it into the new name.
  const deviceCookie = get('trial') === '1' ? 'txj_trial_device' : 'txj_shop_device'
  function identify(req, res) {
    const cookies = Object.fromEntries((req.get('Cookie') || '').split(/;\s*/).map((p) => p.split('=')))
    const token = cookies[deviceCookie] || cookies.txj_device,
      expired = Date.now() - 86400000
    let device =
      token && /^[\w-]{32}$/.test(token)
        ? one('SELECT key,seen FROM devices WHERE key=?', hash(token))
        : null
    if (!device) {
      check(req.method === 'GET' && req.path === '/init', 'DEVICE', 401)
      throttle('new:' + req.socket.remoteAddress, 120)
      const id = random()
      device = { key: hash(id) }
      run('INSERT INTO devices(key,created,seen)VALUES(?,?,?)', device.key, Date.now(), Date.now())
      res.cookie(deviceCookie, id, { ...options, maxAge: 365 * 86400000 })
    } else if (device.seen < expired || !cookies[deviceCookie]) {
      run('UPDATE devices SET seen=? WHERE key=?', Date.now(), device.key)
      res.cookie(deviceCookie, token, { ...options, maxAge: 365 * 86400000 })
    }
    req.device = device.key
    const staff = hash(cookies.txj_staff || '')
    const session = one(
      'SELECT role,expires,token FROM staff_sessions WHERE token=? AND device=? AND expires>?',
      staff,
      req.device,
      Date.now(),
    )
    req.session = session
    req.role = session?.role || 'guest'
  }
  function newSession(req, res, role) {
    const token = random(32),
      now = Date.now()
    run('DELETE FROM staff_sessions WHERE device=? OR expires<=?', req.device, now)
    run(
      'INSERT INTO staff_sessions(token,role,device,expires,created) VALUES(?,?,?,?,?)',
      hash(token),
      role,
      req.device,
      now + 12 * 3600000,
      now,
    )
    res.cookie('txj_staff', token, { ...options, maxAge: 12 * 3600000 })
    audit(role, '登录', req.local ? '电脑本机' : '配对设备')
    return { role }
  }
  function pair(role) {
    check(['owner', 'kitchen'].includes(role))
    const t = random(20),
      now = Date.now()
    for (const [k, v] of pairs) if (v.expires <= now || v.role === role) pairs.delete(k)
    const expires = now + 90000
    let digits
    do {
      digits = String(randomInt(100000000)).padStart(8, '0')
    } while ([...pairs.values()].some((x) => x.digits === digits))
    pairs.set(hash(t), { role, expires, digits })
    return { token: t, role, expires, digits }
  }
  function writePassword(pin) {
    const input = text(pin, 80, 8)
    check(input.length >= 8 && !/^(.)\1+$|^12345678$|^password$/i.test(input), 'WEAK')
    const salt = random()
    set('password', salt + ':' + scryptSync(input, salt, 32).toString('hex'))
  }
  function enrollPassword(pin) {
    check(!get('password'), 'EXISTS', 409)
    writePassword(pin)
  }
  function changePassword(req, res) {
    throttle('password:' + req.device, 6)
    check(req.role === 'owner' && get('ownerName') && get('password'), 'ACCESS', 403)
    check(verify(req.body.oldPin), 'AUTH', 403)
    const pin = text(req.body.pin, 80, 8)
    check(!verify(pin), 'WEAK')
    s.tx(() => {
      writePassword(pin)
      set('initialPin', '0')
      clear()
      audit('owner', '修改登录密码')
      newSession(req, res, 'owner')
    })
  }
  function verify(input) {
    const value = get('password')
    if (!value) return false
    const [salt, digest] = value.split(':')
    return safeMatch(scryptSync(text(input, 80), salt, 32).toString('hex'), digest)
  }
  function login(req, res) {
    const { token, pin } = req.body
    throttle('auth:' + req.socket.remoteAddress, 10, 60000)
    if (token || req.body.digits !== undefined) {
      const digits = req.body.digits
      if (digits !== undefined) {
        throttle('pair-numeric', 30, 90000)
        check(typeof digits === 'string' && /^[0-9]{8}$/.test(digits), 'EXPIRED', 403)
      }
      const key = token
        ? hash(text(token, 48, 20))
        : [...pairs].find(([, p]) => safeMatch(p.digits, digits))?.[0]
      const p = pairs.get(key)
      check(p && p.expires > Date.now(), 'EXPIRED', 403)
      pairs.delete(key)
      return newSession(req, res, p.role)
    }
    if (get('ownerName')) {
      check(
        typeof req.body.name === 'string' &&
          req.body.name.trim() === get('ownerName') &&
          typeof pin === 'string' &&
          verify(pin),
        'AUTH',
        403,
      )
    } else {
      check(req.local, 'PC', 403)
      if (get('password')) check(verify(pin), 'AUTH', 403)
      else check(get('trial') === '1', 'SETUP', 403)
    }
    return newSession(req, res, 'owner')
  }
  function logout(req, res) {
    run('DELETE FROM staff_sessions WHERE device=?', req.device)
    res.clearCookie('txj_staff', options)
  }
  function revoke(req) {
    pairs.clear()
    run('DELETE FROM staff_sessions WHERE device<>?', req.device)
    audit('owner', '撤销其他设备')
  }
  function clear() {
    pairs.clear()
    run('DELETE FROM staff_sessions')
  }
  return {
    identify,
    login,
    logout,
    changePassword,
    newSession,
    pair,
    verify,
    enrollPassword,
    throttle,
    revoke,
    clear,
  }
}
