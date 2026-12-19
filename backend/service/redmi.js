import { execFile } from 'node:child_process'
import { networkInterfaces } from 'node:os'
import { promisify } from 'node:util'
import { join } from 'node:path'
const ip = '10.171.171.116'
const peer = '10.171.171.98'
const present = () =>
  networkInterfaces().WLAN?.some((i) => i.address === ip && i.netmask === '255.255.255.0')
const verify = async () => {
  if (!present()) return false
  const ps = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const script = [
    "$ErrorActionPreference='Stop'",
    '$p=Get-NetConnectionProfile -InterfaceAlias WLAN',
    "if($p.Name -ne 'REDMI K80 Pro 62' -or $p.NetworkCategory -ne 'Private'){exit 1}",
    "$gw=Get-NetRoute -InterfaceAlias WLAN -DestinationPrefix '0.0.0.0/0' -AddressFamily IPv4",
    "if($gw.NextHop -ne '10.171.171.98'){exit 1}",
    "$rule=Get-NetFirewallRule -Name 'TaoXianJu-Redmi-10.171.171.98-8006' -PolicyStore ActiveStore",
    "if($rule.Enabled -ne 'True' -or $rule.Action -ne 'Allow' -or $rule.Profile -ne 'Private'){exit 1}",
    '$port=$rule|Get-NetFirewallPortFilter',
    '$addr=$rule|Get-NetFirewallAddressFilter',
    "if($port.LocalPort -ne 8006 -or $port.Protocol -ne 'TCP' -or ($addr.LocalAddress -join ',') -ne '10.171.171.116' -or ($addr.RemoteAddress -join ',') -ne '10.171.171.98'){exit 1}",
    'if(($rule|Get-NetFirewallApplicationFilter).Program -ne $env:TXJ_EXE){exit 1}',
    "Write-Output 'trusted'",
  ].join(';')
  try {
    const { stdout } = await promisify(execFile)(
      ps,
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, timeout: 12000, env: { ...process.env, TXJ_EXE: process.execPath } },
    )
    return stdout.trim() === 'trusted' && present()
  } catch {
    return false
  }
}
// One-shot capability, never saved to settings. Only the previously authorized phone may connect.
export function waitForHotspot(net, eligible, notify, check = verify, seen = present) {
  let active = false,
    checking = false,
    stopped = false,
    verified = 0
  async function tick() {
    if (checking || stopped) return
    if (!eligible() || (!active && net.ip()) || (active && net.ip() !== ip)) {
      stop()
      return
    }
    if (!seen()) {
      if (active) stop()
      return
    }
    if (active && Date.now() - verified < 30000) return
    checking = true
    try {
      if (!(await check())) {
        if (active) stop()
        return
      }
      if (stopped || !eligible() || !seen() || (!active && net.ip())) return
      verified = Date.now()
      if (active) return
      await net.on(ip)
      if (stopped || !eligible() || !seen()) {
        net.off()
        return
      }
      active = true
      notify()
    } catch {
      if (active) stop()
    } finally {
      checking = false
    }
  }
  const timer = setInterval(tick, 2500)
  timer.unref()
  function stop() {
    if (stopped) return
    stopped = true
    clearInterval(timer)
    if (active && net.ip() === ip) net.off()
    active = false
    notify()
  }
  return {
    tick,
    stop,
    waiting: () => !active && !stopped,
    accept: (local, remote) =>
      local !== ip ||
      (!active && stopped) ||
      (active && seen() && (remote === ip || remote === peer)),
  }
}
