import { DatabaseSync } from 'node:sqlite'
import { readFileSync, mkdirSync } from 'node:fs'
import { complianceGuard } from '../shared/compliance.js'

export const seed = [
  [1, '鱼籽炸酱面', '鱼籽、猪肉酱、葱花 · 咸鲜', 1600],
  [1, '招牌热干面', '芝麻酱、萝卜丁、葱花 · 浓香', 700],
  [1, '牛肉拌面', '卤牛肉、红油 · 微辣', 1900],
  [1, '素拌面', '青菜、香菇 · 素食', 900],
  [2, '清汤鸡蛋面', '鸡蛋、青菜 · 清淡不辣', 1000],
  [2, '鲜肉小馄饨', '猪肉、紫菜 · 清淡不辣', 1200],
  [2, '牛肉汤面', '牛肉、辣油 · 香辣', 2000],
  [2, '青菜汤面', '青菜、素汤 · 清淡不辣', 900],
  [3, '卤蛋', '鸡蛋 · 卤香', 200],
  [3, '加牛肉', '卤牛肉切片', 600],
  [3, '加鱼籽', '一勺鱼籽', 500],
  [3, '炸面窝', '米浆、芝麻 · 酥脆', 300],
  [4, '鲜豆浆', '黄豆 · 温饮', 300],
  [4, '米酒糊', '糯米、酒酿 · 甜口', 500],
  [4, '酸梅汤', '乌梅、冰糖 · 凉饮', 500],
  [1, '葱油拌面', '香葱、酱油、面条 · 葱香', 1100],
  [1, '鸡丝凉面', '鸡肉、黄瓜、芝麻酱 · 凉拌', 1500],
  [2, '排骨汤面', '排骨、青菜 · 浓汤', 2200],
  [2, '香菇鸡汤面', '香菇、鸡肉、青菜 · 鲜香', 1800],
  [3, '茶叶蛋', '鸡蛋、茶叶 · 茶香', 250],
  [3, '卤牛肉', '牛肉切片、香料 · 卤香', 1200],
  [3, '凉拌黄瓜', '黄瓜、蒜末 · 酸爽', 600],
  [4, '黑豆浆', '黑豆 · 温饮', 450],
  [4, '桂花米酿', '糯米、桂花 · 甜饮', 650],
]
export function openDb(path) {
  const dir = new URL('./data/', import.meta.url)
  if (!path) mkdirSync(dir, { recursive: true })
  const db = new DatabaseSync(path ?? new URL('taoxianju.db', dir))
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
  if (!db.prepare('SELECT id FROM shop_settings').get()) {
    db.exec(
      "BEGIN IMMEDIATE; INSERT INTO owner_accounts VALUES(1,'掌柜'); INSERT INTO shop_settings VALUES(1,1,'陶仙居',1); INSERT INTO menu_categories VALUES(1,'干拌面'),(2,'汤面馄饨'),(3,'小食加料'),(4,'饮品');",
    )
    const insert = db.prepare(
      'INSERT INTO menu_items(category_id,name,description,price_cents) VALUES(?,?,?,?)',
    )
    for (const row of seed) {
      if (!complianceGuard(row[1], row[2])) throw Error('菜单文案需调整')
      insert.run(...row)
    }
    db.exec('COMMIT')
  }
  return db
}
if (import.meta.main) {
  const db = openDb()
  console.log(
    db.prepare("SELECT count(*) AS tables FROM sqlite_schema WHERE type='table'").get(),
    db.prepare('SELECT count(*) AS dishes FROM menu_items').get(),
    db.prepare('PRAGMA journal_mode').get(),
    db.prepare('PRAGMA foreign_keys').get(),
  )
  db.close()
}
