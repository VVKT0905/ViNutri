import { q } from '../db/database.js';
import { Food } from '../domain/Food.js';
import { DiaryEntry, WaterLog, NutritionAlert } from '../domain/Tracking.js';

const ENTRY_SELECT = `SELECT f.*, d.id AS entry_id, d.user_id AS entry_user_id, d.log_date, d.meal_type, d.quantity,
  d.unit AS entry_unit, d.grams, d.source AS entry_source, d.logged_at, d.family_meal_id
  FROM diary_entries d JOIN foods f ON f.id = d.food_id`;

function toEntry(r) {
  return new DiaryEntry({
    id: r.entry_id,
    userId: r.entry_user_id,
    logDate: r.log_date,
    mealType: r.meal_type,
    food: Food.fromRow(r),
    quantity: r.quantity,
    unit: r.entry_unit,
    grams: r.grams,
    source: r.entry_source,
    loggedAt: r.logged_at,
    familyMealId: r.family_meal_id ?? null,
  });
}

export const DiaryRepository = {
  findById(id) {
    const r = q.get(`${ENTRY_SELECT} WHERE d.id = ?`, id);
    return r ? toEntry(r) : null;
  },

  listByDate(userId, date) {
    return q.all(`${ENTRY_SELECT} WHERE d.user_id = ? AND d.log_date = ? ORDER BY d.id`, userId, date).map(toEntry);
  },

  listRange(userId, from, to) {
    return q.all(`${ENTRY_SELECT} WHERE d.user_id = ? AND d.log_date BETWEEN ? AND ? ORDER BY d.log_date, d.id`, userId, from, to).map(toEntry);
  },

  insert(e) {
    const { lastInsertRowid } = q.run(
      'INSERT INTO diary_entries (user_id, log_date, meal_type, food_id, quantity, unit, grams, source, family_meal_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      e.userId,
      e.logDate,
      e.mealType,
      e.food.id,
      e.quantity,
      e.unit,
      e.grams,
      e.source,
      e.familyMealId ?? null,
    );
    return this.findById(Number(lastInsertRowid));
  },

  /** Món người dùng hay ghi ở một bữa trong N ngày gần nhất (nhiều lần nhất trước). */
  frequentFoods(userId, mealType, since, limit = 12) {
    return q
      .all(
        `SELECT f.*, COUNT(*) AS times FROM diary_entries d JOIN foods f ON f.id = d.food_id
         WHERE d.user_id = ? AND d.meal_type = ? AND d.log_date >= ?
         GROUP BY f.id ORDER BY times DESC, MAX(d.id) DESC LIMIT ?`,
        userId,
        mealType,
        since,
        limit,
      )
      .map((r) => ({ food: Food.fromRow(r), times: r.times }));
  },

  update(e) {
    q.run('UPDATE diary_entries SET meal_type = ?, quantity = ?, unit = ?, grams = ? WHERE id = ?', e.mealType, e.quantity, e.unit, e.grams, e.id);
    return this.findById(e.id);
  },

  delete(id) {
    q.run('DELETE FROM diary_entries WHERE id = ?', id);
  },

  loggedDates(userId, from, to) {
    return q.all('SELECT DISTINCT log_date FROM diary_entries WHERE user_id = ? AND log_date BETWEEN ? AND ? ORDER BY log_date', userId, from, to).map((r) => r.log_date);
  },
};

export const WaterRepository = {
  listByDate(userId, date) {
    return q.all('SELECT * FROM water_logs WHERE user_id = ? AND log_date = ? ORDER BY id', userId, date).map(WaterLog.fromRow);
  },

  dailyTotals(userId, from, to) {
    return q.all('SELECT log_date, SUM(amount_ml) AS ml FROM water_logs WHERE user_id = ? AND log_date BETWEEN ? AND ? GROUP BY log_date', userId, from, to);
  },

  insert(w) {
    const { lastInsertRowid } = q.run('INSERT INTO water_logs (user_id, log_date, amount_ml) VALUES (?, ?, ?)', w.userId, w.logDate, w.amountMl);
    return WaterLog.fromRow(q.get('SELECT * FROM water_logs WHERE id = ?', Number(lastInsertRowid)));
  },

  findById(id) {
    const r = q.get('SELECT * FROM water_logs WHERE id = ?', id);
    return r ? WaterLog.fromRow(r) : null;
  },

  delete(id) {
    q.run('DELETE FROM water_logs WHERE id = ?', id);
  },
};

export const AlertRepository = {
  /** Thêm mới hoặc cập nhật cảnh báo cùng loại trong ngày (giữ trạng thái đã đọc nếu giá trị không tăng). */
  upsert(a) {
    q.run(
      `INSERT INTO nutrition_alerts (user_id, alert_date, type, nutrient, severity, value, limit_value, message)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, alert_date, type, nutrient) DO UPDATE SET
         is_read = CASE WHEN excluded.severity <> nutrition_alerts.severity THEN 0 ELSE nutrition_alerts.is_read END,
         severity = excluded.severity, value = excluded.value, limit_value = excluded.limit_value, message = excluded.message`,
      a.userId,
      a.alertDate,
      a.type,
      a.nutrient,
      a.severity,
      a.value,
      a.limitValue,
      a.message,
    );
  },

  /** Xóa các cảnh báo của ngày không còn đúng nữa (vd: người dùng xóa bớt món). */
  deleteStale(userId, date, type, keepNutrients) {
    const keep = keepNutrients.length ? keepNutrients : ['__none__'];
    q.run(`DELETE FROM nutrition_alerts WHERE user_id = ? AND alert_date = ? AND type = ? AND nutrient NOT IN (${keep.map(() => '?').join(',')})`, userId, date, type, ...keep);
  },

  list(userId, { unreadOnly = false, date = null, limit = 50 } = {}) {
    return q
      .all(
        `SELECT * FROM nutrition_alerts WHERE user_id = ? AND (? = 0 OR is_read = 0) AND (? IS NULL OR alert_date = ?) ORDER BY alert_date DESC, id DESC LIMIT ?`,
        userId,
        unreadOnly ? 1 : 0,
        date,
        date,
        limit,
      )
      .map(NutritionAlert.fromRow);
  },

  markRead(userId, id) {
    q.run('UPDATE nutrition_alerts SET is_read = 1 WHERE id = ? AND user_id = ?', id, userId);
  },

  markAllRead(userId) {
    q.run('UPDATE nutrition_alerts SET is_read = 1 WHERE user_id = ?', userId);
  },

  unreadCount(userId) {
    return q.get('SELECT COUNT(*) AS n FROM nutrition_alerts WHERE user_id = ? AND is_read = 0', userId).n;
  },
};
