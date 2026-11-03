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
