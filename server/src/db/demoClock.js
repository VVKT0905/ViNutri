import { getDb, q, transaction } from './database.js';
import { DEMO_EMAILS } from './demoAccounts.js';
import { todayISO } from '../utils/common.js';

/**
 * DỮ LIỆU DEMO TỰ "TRÔI" THEO NGÀY HIỆN TẠI
 * Dữ liệu mẫu được sinh quanh ngày seed (mốc). Khi hôm nay > mốc, mọi cột ngày của dữ liệu thuộc
 * tài khoản demo (và thành viên gia đình do họ quản lý) được dịch thêm Δ ngày, để màn hình demo luôn
 * có "hôm nay", "7 ngày qua"... Dữ liệu của người dùng khác không bị chạm tới.
 */
const ANCHOR_KEY = 'demo_anchor_date';

// Kiểu cột: date = 'YYYY-MM-DD', datetime = 'YYYY-MM-DD HH:MM:SS', local = 'YYYY-MM-DDTHH:MM'
const EXPR = {
  date: (c, n) => `date(${c}, '+${n} days')`,
  datetime: (c, n) => `datetime(${c}, '+${n} days')`,
  local: (c, n) => `strftime('%Y-%m-%dT%H:%M', ${c}, '+${n} days')`,
};

const USERS = 'user_id IN (SELECT id FROM demo_ids)';
const CONNS = 'connection_id IN (SELECT id FROM expert_connections WHERE user_id IN (SELECT id FROM demo_ids))';
const HOUSES = 'household_id IN (SELECT id FROM households WHERE owner_id IN (SELECT id FROM demo_ids))';

/** Bảng cần dịch. `unique`: cột ngày nằm trong ràng buộc UNIQUE => dịch từng dòng, ngày lớn trước. */
const TARGETS = [
  { table: 'diary_entries', where: USERS, cols: { log_date: 'date', logged_at: 'datetime' } },
  { table: 'water_logs', where: USERS, cols: { log_date: 'date', logged_at: 'datetime' } },
  { table: 'nutrition_alerts', where: USERS, cols: { alert_date: 'date', created_at: 'datetime' }, unique: 'alert_date' },
  { table: 'workout_logs', where: USERS, cols: { log_date: 'date', created_at: 'datetime' } },
  { table: 'health_metrics', where: USERS, cols: { metric_date: 'date' }, unique: 'metric_date' },
  { table: 'health_connections', where: USERS, cols: { connected_at: 'datetime', last_sync_at: 'datetime' } },
  { table: 'body_measurements', where: USERS, cols: { measured_on: 'date' } },
  { table: 'meal_plans', where: USERS, cols: { start_date: 'date', end_date: 'date', created_at: 'datetime' } },
  { table: 'meal_plan_items', where: `plan_id IN (SELECT id FROM meal_plans WHERE ${USERS})`, cols: { plan_date: 'date' } },
  { table: 'expert_connections', where: USERS, cols: { requested_at: 'datetime', responded_at: 'datetime' } },
  { table: 'chat_messages', where: CONNS, cols: { sent_at: 'datetime', read_at: 'datetime' } },
  { table: 'appointments', where: CONNS, cols: { scheduled_at: 'local', created_at: 'datetime' } },
  { table: 'family_plans', where: HOUSES, cols: { start_date: 'date', end_date: 'date', created_at: 'datetime' } },
  { table: 'family_plan_items', where: `family_plan_id IN (SELECT id FROM family_plans WHERE ${HOUSES})`, cols: { plan_date: 'date' } },
  { table: 'family_meals', where: HOUSES, cols: { meal_date: 'date', created_at: 'datetime' } },
];

const tableExists = (name) => !!q.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?", name);
const columnExists = (table, col) => q.all(`PRAGMA table_info(${table})`).some((c) => c.name === col);
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);

export const DemoClock = {
  anchor() {
    if (!tableExists('app_meta')) return null;
    return q.get('SELECT value FROM app_meta WHERE key = ?', ANCHOR_KEY)?.value ?? null;
  },

  markAnchor(iso = todayISO()) {
    q.run('INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', ANCHOR_KEY, iso);
  },

  /** CSDL seed trước khi có cơ chế này: lấy mốc = ngày nhật ký demo mới nhất (seed luôn ghi "hôm nay"). */
  ensureAnchor() {
    if (this.anchor()) return this.anchor();
    const ids = this.demoUserIds();
    if (!ids.length) return null;
    const latest = q.get(`SELECT MAX(log_date) AS d FROM diary_entries WHERE user_id IN (${ids.map(() => '?').join(',')})`, ...ids)?.d;
    if (latest) this.markAnchor(latest);
    return latest ?? null;
  },

  /** Id tài khoản demo + thành viên phụ thuộc do họ quản lý. */
  demoUserIds() {
    const marks = DEMO_EMAILS.map(() => '?').join(',');
    const owners = q.all(`SELECT id FROM users WHERE email IN (${marks})`, ...DEMO_EMAILS).map((r) => r.id);
    if (!owners.length || !columnExists('users', 'managed_by')) return owners;
    const deps = q.all(`SELECT id FROM users WHERE managed_by IN (${owners.map(() => '?').join(',')})`, ...owners).map((r) => r.id);
    return [...owners, ...deps];
  },

  /** Dịch dữ liệu demo tới `today`. Trả về số ngày đã dịch (0 nếu không cần). */
  rollForward(today = todayISO()) {
    const anchor = this.anchor();
    if (!anchor || anchor >= today) return 0;
    const n = daysBetween(anchor, today);
    const ids = this.demoUserIds();
    transaction((db) => {
      db.exec('CREATE TEMP TABLE IF NOT EXISTS demo_ids (id INTEGER PRIMARY KEY)');
      db.exec('DELETE FROM demo_ids');
      const ins = db.prepare('INSERT INTO demo_ids (id) VALUES (?)');
      for (const id of ids) ins.run(id);
      for (const t of TARGETS) {
        if (!tableExists(t.table)) continue;
        const sets = Object.entries(t.cols).map(([c, kind]) => `${c} = ${EXPR[kind](c, n)}`).join(', ');
        if (t.unique) {
          // Dời từng dòng, ngày muộn nhất trước => không bao giờ đè lên dòng chưa dời (Δ > 0)
          const rows = db.prepare(`SELECT id FROM ${t.table} WHERE ${t.where} ORDER BY ${t.unique} DESC`).all();
          const upd = db.prepare(`UPDATE ${t.table} SET ${sets} WHERE id = ?`);
          for (const r of rows) upd.run(r.id);
        } else {
          db.exec(`UPDATE ${t.table} SET ${sets} WHERE ${t.where}`);
        }
      }
      // tiêu đề kiểu "Thực đơn 7 ngày từ 13/11/2026" phải khớp ngày mới
      db.exec(`UPDATE meal_plans SET title = 'Thực đơn ' || CAST(julianday(end_date) - julianday(start_date) + 1 AS INTEGER) || ' ngày từ ' || strftime('%d/%m/%Y', start_date)
               WHERE user_id IN (SELECT id FROM demo_ids) AND source = 'AUTO' AND title LIKE 'Thực đơn % ngày từ %'`);
      db.exec('DELETE FROM demo_ids');
    });
    this.markAnchor(today);
    return n;
  },
};

/**
 * Gọi khi khởi động và định kỳ: an toàn khi chưa có dữ liệu demo.
 * @param {{onShift?: (today:string) => void}} opts  việc cần làm thêm sau khi dời (vd dựng lại dữ liệu phụ thuộc âm lịch)
 */
export function rollDemoData({ onShift } = {}) {
  getDb();
  if (process.env.SEED_DEMO === 'false') return 0;
  DemoClock.ensureAnchor();
  const today = todayISO();
  const n = DemoClock.rollForward(today);
  if (n > 0) {
    onShift?.(today);
    console.log(`[ViNutri] Dữ liệu demo đã dời thêm ${n} ngày cho khớp hôm nay.`);
  }
  return n;
}
