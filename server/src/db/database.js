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

let txDepth = 0;

/**
 * Chạy fn trong một giao dịch; lỗi => rollback.
 * Gọi lồng nhau được: giao dịch ngoài dùng BEGIN/COMMIT, giao dịch trong dùng SAVEPOINT
 * nên lỗi ở trong chỉ hoàn tác phần của nó (hoặc cả giao dịch nếu lỗi được ném tiếp ra ngoài).
 */
export function transaction(fn) {
  const d = getDb();
  const sp = `sp_${txDepth}`;
  d.exec(txDepth === 0 ? 'BEGIN' : `SAVEPOINT ${sp}`);
  txDepth++;
  try {
    const result = fn(d);
    txDepth--;
    d.exec(txDepth === 0 ? 'COMMIT' : `RELEASE ${sp}`);
    return result;
  } catch (err) {
    txDepth--;
    d.exec(txDepth === 0 ? 'ROLLBACK' : `ROLLBACK TO ${sp}; RELEASE ${sp}`);
    throw err;
  }
}

// Tiện ích truy vấn ngắn gọn cho tầng repository
export const q = {
  get: (sql, ...params) => getDb().prepare(sql).get(...params) ?? null,
  all: (sql, ...params) => getDb().prepare(sql).all(...params),
  run: (sql, ...params) => getDb().prepare(sql).run(...params),
};
