import { seed } from '../db.js'
import { day, check } from './store.js'
import { feedback } from './feedback.js'
import { demoDays } from '../../shared/reports.js'
import { complianceGuard } from '../../shared/compliance.js'

export function seedTrial(s) {
  check(s.get('trial') === '1', 'ACCESS', 403)
  return s.tx(() => {
    if (!s.get('demo30')) {
      let added = 0
      for (const [idx, row] of seed.entries()) {
        if (idx < 15) continue
        check(complianceGuard(row[1], row[2]), 'WORDS')
        added += s.run(
          'INSERT OR IGNORE INTO menu_items(id,category_id,name,description,price_cents) VALUES(?,?,?,?,?)',
          idx + 1,
          ...row,
        ).changes
      }
      if (added) s.bump()
      const today = day()
      for (const d of demoDays(
        s.menu().items.filter((i) => i.id <= 24),
        today,
      )) {
        for (const x of d.entries)
          s.run(
            "INSERT INTO ledger_entries(owner_account_id,day,goods,quantity,unit,amount_cents,created_at,source) VALUES(1,?,?,?,?,?,?,'demo')",
            x.day,
            x.goods,
            x.quantity,
            x.unit,
            x.amount_cents,
            x.created_at,
          )
        s.run(
          'INSERT OR IGNORE INTO daily_weather_sales VALUES(1,?,?,?)',
          d.day,
          d.weather,
          d.sales,
        )
      }
      s.set('demo30', today)
    }
    feedback(s).addSamples()
    return {
      ...s.one(
        "SELECT count(*) entries,count(DISTINCT day) days,min(day) start,max(day) end FROM ledger_entries WHERE source='demo'",
      ),
      weather: s.one('SELECT count(*) n FROM daily_weather_sales').n,
      menu: s.menu().items.length,
      reviews: feedback(s).list().length,
      alerts: feedback(s).alerts().length,
    }
  })
}
