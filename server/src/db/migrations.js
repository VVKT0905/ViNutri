/**
 * Migration CSDL có đánh số phiên bản.
 * - schema.sql là nền (phiên bản 0), luôn chạy trước với CREATE ... IF NOT EXISTS.
 * - Mỗi migration chỉ chạy một lần; phiên bản đã áp dụng lưu ở PRAGMA user_version.
 * - Mỗi migration chạy trong một giao dịch: lỗi giữa chừng => rollback, user_version không đổi.
 */
export const MIGRATIONS = [
  {
    version: 1,
    name: 'app_meta',
    up(db) {
      db.exec('CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    },
  },
];

/** Áp dụng các migration chưa chạy; trả về phiên bản hiện tại. */
export function runMigrations(db, migrations = MIGRATIONS) {
  let current = db.prepare('PRAGMA user_version').get().user_version;
  for (const m of migrations) {
    if (m.version <= current) continue;
    db.exec('BEGIN');
    try {
      m.up(db);
      db.exec(`PRAGMA user_version = ${Number(m.version)}`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw new Error(`Migration ${m.version} (${m.name}) lỗi: ${err.message}`);
    }
    current = m.version;
  }
  return current;
}
