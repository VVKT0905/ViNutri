import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';
import { runMigrations } from './migrations.js';

const here = path.dirname(fileURLToPath(import.meta.url));
let db = null;

/** Mở (hoặc trả về) kết nối SQLite dùng chung, tự tạo bảng nếu chưa có. */
export function getDb() {
  if (db) return db;
  if (config.dbPath !== ':memory:') fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
  db = new DatabaseSync(config.dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (config.dbPath !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec(fs.readFileSync(path.join(here, 'schema.sql'), 'utf8'));
  runMigrations(db);
  return db;
}

export function closeDb() {
  if (db) db.close();
  db = null;
}

/** Chạy fn trong một giao dịch; lỗi => rollback. */
export function transaction(fn) {
  const d = getDb();
  d.exec('BEGIN');
  try {
    const result = fn(d);
    d.exec('COMMIT');
    return result;
  } catch (err) {
    d.exec('ROLLBACK');
    throw err;
  }
}

// Tiện ích truy vấn ngắn gọn cho tầng repository
export const q = {
  get: (sql, ...params) => getDb().prepare(sql).get(...params) ?? null,
  all: (sql, ...params) => getDb().prepare(sql).all(...params),
  run: (sql, ...params) => getDb().prepare(sql).run(...params),
};
