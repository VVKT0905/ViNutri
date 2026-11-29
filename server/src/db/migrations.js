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
  {
    version: 2,
    name: 'family_meals',
    up(db) {
      // Thành viên phụ thuộc: tài khoản không đăng nhập, do một người dùng quản lý
      db.exec('ALTER TABLE users ADD COLUMN managed_by INTEGER REFERENCES users(id) ON DELETE CASCADE');
      db.exec('CREATE INDEX idx_users_managed_by ON users(managed_by)');
      // Ăn chay theo âm lịch: NONE | TWO (mùng 1, rằm) | FOUR (1, 14, 15, ngày cuối tháng)
      db.exec("ALTER TABLE goals ADD COLUMN vegetarian_days TEXT NOT NULL DEFAULT 'NONE' CHECK (vegetarian_days IN ('NONE','TWO','FOUR'))");
      db.exec(`
        CREATE TABLE households (
          id               INTEGER PRIMARY KEY AUTOINCREMENT,
          owner_id         INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
          name             TEXT NOT NULL,
          shared_meals     TEXT NOT NULL DEFAULT '["DINNER"]',
          daily_budget_vnd INTEGER NOT NULL DEFAULT 300000,
          created_at       TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE TABLE household_members (
          household_id INTEGER NOT NULL REFERENCES households(id) ON DELETE CASCADE,
          user_id      INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
          relation     TEXT NOT NULL DEFAULT '',
          sort_order   INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY (household_id, user_id)
        );
        CREATE TABLE family_plans (
          id           INTEGER PRIMARY KEY AUTOINCREMENT,
          household_id INTEGER NOT NULL REFERENCES households(id) ON DELETE CASCADE,
          title        TEXT NOT NULL,
          start_date   TEXT NOT NULL,
          end_date     TEXT NOT NULL,
          budget_vnd   INTEGER NOT NULL,
          created_at   TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE TABLE family_plan_items (
          id             INTEGER PRIMARY KEY AUTOINCREMENT,
          family_plan_id INTEGER NOT NULL REFERENCES family_plans(id) ON DELETE CASCADE,
          plan_date      TEXT NOT NULL,
          meal_type      TEXT NOT NULL CHECK (meal_type IN ('BREAKFAST','LUNCH','DINNER','SNACK')),
          member_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          food_id        INTEGER NOT NULL REFERENCES foods(id),
          grams          REAL NOT NULL CHECK (grams > 0),
          shared         INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX idx_family_plan_items ON family_plan_items(family_plan_id, plan_date);
        CREATE TABLE family_meals (
          id             INTEGER PRIMARY KEY AUTOINCREMENT,
          household_id   INTEGER NOT NULL REFERENCES households(id) ON DELETE CASCADE,
          meal_date      TEXT NOT NULL,
          meal_type      TEXT NOT NULL CHECK (meal_type IN ('BREAKFAST','LUNCH','DINNER','SNACK')),
          family_plan_id INTEGER REFERENCES family_plans(id) ON DELETE SET NULL,
          created_by     INTEGER NOT NULL REFERENCES users(id),
          created_at     TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX idx_family_meals ON family_meals(household_id, meal_date);
      `);
      // Dựng lại diary_entries (SQLite không sửa được CHECK): thêm nguồn FAMILY_MEAL + liên kết mâm
      db.exec(`
        CREATE TABLE diary_entries_new (
          id             INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          log_date       TEXT NOT NULL,
          meal_type      TEXT NOT NULL CHECK (meal_type IN ('BREAKFAST','LUNCH','DINNER','SNACK')),
          food_id        INTEGER NOT NULL REFERENCES foods(id),
          quantity       REAL NOT NULL,
          unit           TEXT NOT NULL CHECK (unit IN ('G','ML','SERVING')),
          grams          REAL NOT NULL,
          source         TEXT NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('MANUAL','BARCODE','AI_PHOTO','MEAL_PLAN','SUGGESTION','FAMILY_MEAL')),
          logged_at      TEXT NOT NULL DEFAULT (datetime('now')),
          family_meal_id INTEGER REFERENCES family_meals(id) ON DELETE CASCADE
        );
        INSERT INTO diary_entries_new (id, user_id, log_date, meal_type, food_id, quantity, unit, grams, source, logged_at)
          SELECT id, user_id, log_date, meal_type, food_id, quantity, unit, grams, source, logged_at FROM diary_entries;
        DROP TABLE diary_entries;
        ALTER TABLE diary_entries_new RENAME TO diary_entries;
        CREATE INDEX idx_diary_user_date ON diary_entries(user_id, log_date);
        CREATE INDEX idx_diary_family_meal ON diary_entries(family_meal_id);
      `);
    },
  },
  {
    version: 3,
    name: 'token_version',
    up(db) {
      // Tăng khi đổi mật khẩu / đăng xuất mọi thiết bị => mọi token cũ mất hiệu lực
      db.exec('ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0');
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
