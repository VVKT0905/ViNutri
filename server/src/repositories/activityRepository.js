import { q } from '../db/database.js';
import { ExerciseType, WorkoutLog, HealthConnection, HealthMetric, BodyMeasurement } from '../domain/Activity.js';

const WORKOUT_SELECT = `SELECT w.*, t.code AS t_code, t.name AS t_name, t.category AS t_category, t.met AS t_met
  FROM workout_logs w JOIN exercise_types t ON t.id = w.exercise_type_id`;

function toWorkout(r) {
  return new WorkoutLog({
    id: r.id,
    userId: r.user_id,
    logDate: r.log_date,
    exerciseType: new ExerciseType({ id: r.exercise_type_id, code: r.t_code, name: r.t_name, category: r.t_category, met: r.t_met }),
    durationMin: r.duration_min,
    caloriesBurned: r.calories_burned,
    source: r.source,
    provider: r.provider,
    note: r.note,
  });
}

export const ExerciseRepository = {
  listTypes() {
    return q.all('SELECT * FROM exercise_types ORDER BY category, name').map(ExerciseType.fromRow);
  },

  findType(id) {
    const r = q.get('SELECT * FROM exercise_types WHERE id = ?', id);
    return r ? ExerciseType.fromRow(r) : null;
  },

  findTypeByCode(code) {
    const r = q.get('SELECT * FROM exercise_types WHERE code = ?', code);
    return r ? ExerciseType.fromRow(r) : null;
  },

  insertWorkout(w) {
    const { lastInsertRowid } = q.run(
      'INSERT INTO workout_logs (user_id, log_date, exercise_type_id, duration_min, calories_burned, source, provider, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      w.userId,
      w.logDate,
      w.exerciseType.id,
      w.durationMin,
      w.caloriesBurned,
      w.source,
      w.provider,
      w.note,
    );
    return this.findWorkout(Number(lastInsertRowid));
  },

  findWorkout(id) {
    const r = q.get(`${WORKOUT_SELECT} WHERE w.id = ?`, id);
    return r ? toWorkout(r) : null;
  },

  listWorkouts(userId, from, to) {
    return q.all(`${WORKOUT_SELECT} WHERE w.user_id = ? AND w.log_date BETWEEN ? AND ? ORDER BY w.log_date DESC, w.id DESC`, userId, from, to).map(toWorkout);
  },

  deleteWorkout(id) {
    q.run('DELETE FROM workout_logs WHERE id = ?', id);
  },

  /** Xóa buổi tập đồng bộ cũ trong khoảng ngày trước khi ghi dữ liệu mới (tránh trùng). */
  deleteSynced(userId, provider, from, to) {
    q.run("DELETE FROM workout_logs WHERE user_id = ? AND source = 'HEALTH_SYNC' AND provider = ? AND log_date BETWEEN ? AND ?", userId, provider, from, to);
  },
};

export const HealthRepository = {
  listConnections(userId) {
    return q.all('SELECT * FROM health_connections WHERE user_id = ?', userId).map(HealthConnection.fromRow);
  },

  findConnection(userId, provider) {
    const r = q.get('SELECT * FROM health_connections WHERE user_id = ? AND provider = ?', userId, provider);
    return r ? HealthConnection.fromRow(r) : null;
  },

  connect(userId, provider) {
    q.run(
      `INSERT INTO health_connections (user_id, provider, status, connected_at) VALUES (?, ?, 'CONNECTED', datetime('now'))
       ON CONFLICT(user_id, provider) DO UPDATE SET status = 'CONNECTED', connected_at = datetime('now')`,
      userId,
      provider,
    );
    return this.findConnection(userId, provider);
  },

  disconnect(userId, provider) {
    q.run("UPDATE health_connections SET status = 'DISCONNECTED' WHERE user_id = ? AND provider = ?", userId, provider);
  },

  touchSync(userId, provider) {
    q.run("UPDATE health_connections SET last_sync_at = datetime('now') WHERE user_id = ? AND provider = ?", userId, provider);
  },

  upsertMetric(userId, m) {
    q.run(
      `INSERT INTO health_metrics (user_id, metric_date, provider, steps, avg_heart_rate, resting_heart_rate, active_kcal) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, metric_date, provider) DO UPDATE SET steps = excluded.steps, avg_heart_rate = excluded.avg_heart_rate,
         resting_heart_rate = excluded.resting_heart_rate, active_kcal = excluded.active_kcal`,
      userId,
      m.metricDate,
      m.provider,
      m.steps,
      m.avgHeartRate,
      m.restingHeartRate,
      m.activeKcal,
    );
  },

  listMetrics(userId, from, to) {
    return q.all('SELECT * FROM health_metrics WHERE user_id = ? AND metric_date BETWEEN ? AND ? ORDER BY metric_date', userId, from, to).map(HealthMetric.fromRow);
  },
};

export const MeasurementRepository = {
  list(userId, from, to) {
    return q.all('SELECT * FROM body_measurements WHERE user_id = ? AND measured_on BETWEEN ? AND ? ORDER BY measured_on, id', userId, from, to).map(BodyMeasurement.fromRow);
  },

  latest(userId) {
    const r = q.get('SELECT * FROM body_measurements WHERE user_id = ? ORDER BY measured_on DESC, id DESC LIMIT 1', userId);
    return r ? BodyMeasurement.fromRow(r) : null;
  },

  findById(id) {
    const r = q.get('SELECT * FROM body_measurements WHERE id = ?', id);
    return r ? BodyMeasurement.fromRow(r) : null;
  },

  insert(m) {
    const { lastInsertRowid } = q.run(
      'INSERT INTO body_measurements (user_id, measured_on, weight_kg, body_fat_pct, waist_cm, hip_cm, chest_cm, arm_cm, thigh_cm, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      m.userId,
      m.measuredOn,
      m.weightKg,
      m.bodyFatPct,
      m.waistCm,
      m.hipCm,
      m.chestCm,
      m.armCm,
      m.thighCm,
      m.note,
    );
    return this.findById(Number(lastInsertRowid));
  },

  delete(id) {
    q.run('DELETE FROM body_measurements WHERE id = ?', id);
  },
};
