PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
PRAGMA busy_timeout=3000;
CREATE TABLE IF NOT EXISTS owner_accounts(id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS shop_settings(id INTEGER PRIMARY KEY, owner_account_id INTEGER NOT NULL REFERENCES owner_accounts, name TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS menu_categories(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS menu_items(
 id INTEGER PRIMARY KEY, category_id INTEGER NOT NULL REFERENCES menu_categories,
 name TEXT NOT NULL, description TEXT NOT NULL, price_cents INTEGER NOT NULL CHECK(price_cents>0),
 sold_out INTEGER NOT NULL DEFAULT 0 CHECK(sold_out IN (0,1)), deleted INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS active_names ON menu_items(name) WHERE deleted=0;
CREATE TABLE IF NOT EXISTS ingredients(id INTEGER PRIMARY KEY,name TEXT NOT NULL,unit TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS menu_item_recipes(menu_item_id INTEGER REFERENCES menu_items, ingredient_id INTEGER REFERENCES ingredients, amount INTEGER NOT NULL, PRIMARY KEY(menu_item_id, ingredient_id));
CREATE TABLE IF NOT EXISTS orders(
 id INTEGER PRIMARY KEY, owner_account_id INTEGER NOT NULL REFERENCES owner_accounts, table_no TEXT NOT NULL,
 mode TEXT NOT NULL CHECK(mode IN ('dine_in','takeaway')), status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','preparing','ready','completed')),
 total_cents INTEGER NOT NULL, scan_started_at INTEGER NOT NULL, created_at INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS order_items(
 id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders, menu_item_id INTEGER NOT NULL REFERENCES menu_items, name TEXT NOT NULL,
 spec TEXT NOT NULL, note TEXT NOT NULL, price_cents INTEGER NOT NULL, quantity INTEGER NOT NULL, subtotal_cents INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS order_lines ON order_items(order_id);
CREATE TABLE IF NOT EXISTS kitchen_tickets(id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL UNIQUE REFERENCES orders, received_at INTEGER NOT NULL, elapsed_ms INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ledger_entries(id INTEGER PRIMARY KEY,owner_account_id INTEGER NOT NULL REFERENCES owner_accounts,order_id INTEGER REFERENCES orders,amount_cents INTEGER NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS daily_weather_sales(owner_account_id INTEGER NOT NULL REFERENCES owner_accounts,day TEXT NOT NULL,weather TEXT,sales_cents INTEGER NOT NULL,PRIMARY KEY(owner_account_id,day));
CREATE TABLE IF NOT EXISTS prep_recommendations(id INTEGER PRIMARY KEY,owner_account_id INTEGER NOT NULL REFERENCES owner_accounts,day TEXT NOT NULL,ingredient_id INTEGER REFERENCES ingredients,amount INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS members(id INTEGER PRIMARY KEY,owner_account_id INTEGER NOT NULL REFERENCES owner_accounts,name TEXT,points INTEGER NOT NULL DEFAULT 0,consent INTEGER NOT NULL DEFAULT 0 CHECK(consent IN(0,1)));
CREATE TABLE IF NOT EXISTS member_point_logs(id INTEGER PRIMARY KEY,member_id INTEGER NOT NULL REFERENCES members,delta INTEGER NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS member_coupons(id INTEGER PRIMARY KEY,member_id INTEGER NOT NULL REFERENCES members,value_cents INTEGER NOT NULL,expires_at INTEGER);
CREATE TABLE IF NOT EXISTS reminder_logs(id INTEGER PRIMARY KEY,member_id INTEGER NOT NULL REFERENCES members,created_at INTEGER NOT NULL,message TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS require_consent BEFORE INSERT ON reminder_logs WHEN (SELECT consent FROM members WHERE id=NEW.member_id) IS NOT 1
BEGIN SELECT RAISE(ABORT,'NO_CONSENT'); END;
CREATE TABLE IF NOT EXISTS reviews(id INTEGER PRIMARY KEY,order_id INTEGER REFERENCES orders,content TEXT NOT NULL,reply TEXT,created_at INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS dish_images(item INTEGER PRIMARY KEY REFERENCES menu_items(id), mime TEXT NOT NULL, bytes BLOB NOT NULL, ai INTEGER NOT NULL CHECK(ai IN (0,1))) STRICT;
