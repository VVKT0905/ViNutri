// Kiểm thử migration CSDL có đánh số phiên bản (PRAGMA user_version)
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:';
process.env.GEMINI_API_KEY = '';

const { getDb } = await import('../src/db/database.js');
const { MIGRATIONS, runMigrations } = await import('../src/db/migrations.js');

const version = (db) => db.prepare('PRAGMA user_version').get().user_version;
const hasTable = (db, name) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);

test('migrations: CSDL mới có user_version = MIGRATIONS.length và bảng app_meta', () => {
  const db = getDb();
  assert.equal(version(db), MIGRATIONS.length);
  assert.ok(hasTable(db, 'app_meta'));
});

test('migrations: chạy lại không làm gì', () => {
  const db = getDb();
  const before = version(db);
  assert.equal(runMigrations(db), before);
  assert.equal(version(db), before);
});

const cols = (db, table) => db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);

test('migrations: M2 có households, family_plan_items, users.managed_by, goals.vegetarian_days, diary_entries.family_meal_id', () => {
  const db = getDb();
  for (const t of ['households', 'household_members', 'family_plans', 'family_plan_items', 'family_meals']) assert.ok(hasTable(db, t), t);
  assert.ok(cols(db, 'users').includes('managed_by'));
  assert.ok(cols(db, 'goals').includes('vegetarian_days'));
  assert.ok(cols(db, 'diary_entries').includes('family_meal_id'));
});

test('migrations: dữ liệu nhật ký cũ còn nguyên sau khi dựng lại bảng diary_entries', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { DatabaseSync } = await import('node:sqlite');
  const old = new DatabaseSync(':memory:');
  old.exec('PRAGMA foreign_keys = ON;');
  old.exec(fs.readFileSync(path.join(import.meta.dirname, '../src/db/schema.sql'), 'utf8'));
  runMigrations(old, MIGRATIONS.filter((m) => m.version === 1));
  old.exec("INSERT INTO users (email, password_hash, full_name, role) VALUES ('a@b.vn', 'x', 'A', 'USER')");
  old.exec("INSERT INTO foods (name, category, kind) VALUES ('Cơm', 'Ngũ cốc & tinh bột', 'INGREDIENT')");
  old.exec("INSERT INTO diary_entries (user_id, log_date, meal_type, food_id, quantity, unit, grams) VALUES (1, '2026-01-01', 'LUNCH', 1, 150, 'G', 150)");
  assert.equal(runMigrations(old), MIGRATIONS.length);
  assert.equal(old.prepare('SELECT COUNT(*) AS n FROM diary_entries').get().n, 1);
  // nguồn mới FAMILY_MEAL được chấp nhận
  old.exec("INSERT INTO diary_entries (user_id, log_date, meal_type, food_id, quantity, unit, grams, source) VALUES (1, '2026-01-02', 'DINNER', 1, 100, 'G', 100, 'FAMILY_MEAL')");
  assert.equal(old.prepare("SELECT COUNT(*) AS n FROM diary_entries WHERE source = 'FAMILY_MEAL'").get().n, 1);
  old.close();
});
