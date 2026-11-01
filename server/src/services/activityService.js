import { WorkoutLog, BodyMeasurement } from '../domain/Activity.js';
import { HealthProvider } from '../domain/enums.js';
import { ExerciseRepository, HealthRepository, MeasurementRepository } from '../repositories/activityRepository.js';
import { ProfileRepository } from '../repositories/profileRepository.js';
import { HEALTH_ADAPTERS } from '../integrations/healthProviders.js';
import { addDays, badRequest, check, forbidden, notFound, todayISO } from '../utils/common.js';

const RANGE_DAYS = { week: 7, month: 30, quarter: 90, year: 365, all: 3650 };

export const ActivityService = {
  listTypes() {
    return ExerciseRepository.listTypes();
  },

  /** Ghi buổi tập: calo = nhập tay hoặc tự tính theo MET × cân nặng × thời gian. */
  logWorkout(user, data) {
    const type = ExerciseRepository.findType(Number(data.exerciseTypeId));
    if (!type) throw badRequest('Loại vận động không hợp lệ');
    const weight = ProfileRepository.getBody(user.id).weightKg || 60;
    const w = WorkoutLog.create(
      user.id,
      check.date(data.date || todayISO()),
      type,
      check.number(data.durationMin, 'Thời gian (phút)', { min: 1, max: 600 }),
      weight,
      check.number(data.caloriesBurned, 'Calo đốt cháy', { min: 1, max: 5000, optional: true }),
      check.string(data.note, 'Ghi chú', { min: 0, max: 200, optional: true }),
    );
    return ExerciseRepository.insertWorkout(w);
  },

  listWorkouts(userId, { from, to }) {
    const end = check.date(to || todayISO());
    const start = check.date(from || addDays(end, -13));
    return ExerciseRepository.listWorkouts(userId, start, end);
  },

  deleteWorkout(user, id) {
    const w = ExerciseRepository.findWorkout(Number(id));
    if (!w) throw notFound();
    if (w.userId !== user.id) throw forbidden();
    ExerciseRepository.deleteWorkout(w.id);
  },

  // ----- Đồng bộ nền tảng sức khỏe -----
  connections(userId) {
    const existing = new Map(HealthRepository.listConnections(userId).map((c) => [c.provider, c]));
    return Object.entries(HealthProvider).map(([code, name]) => ({
      provider: code,
      name,
      simulated: HEALTH_ADAPTERS[code].isSimulated,
      status: existing.get(code)?.status || 'DISCONNECTED',
      connectedAt: existing.get(code)?.connectedAt || null,
      lastSyncAt: existing.get(code)?.lastSyncAt || null,
    }));
  },

  connect(user, provider) {
    check.oneOf(provider, 'Nền tảng', Object.keys(HealthProvider));
    HealthRepository.connect(user.id, provider);
    return this.sync(user, provider);
  },

  disconnect(user, provider) {
    check.oneOf(provider, 'Nền tảng', Object.keys(HealthProvider));
    HealthRepository.disconnect(user.id, provider);
    return this.connections(user.id);
  },

  /** Lấy dữ liệu 7 ngày gần nhất qua Adapter, ghi chỉ số + buổi tập (thay thế bản đồng bộ cũ). */
  async sync(user, provider) {
    const conn = HealthRepository.findConnection(user.id, provider);
    if (!conn?.isConnected()) throw badRequest('Chưa kết nối nền tảng này');
    const adapter = HEALTH_ADAPTERS[provider];
    const to = todayISO();
    const from = addDays(to, -6);
    const { metrics, workouts } = await adapter.fetchRange(user.id, from, to);
    const weight = ProfileRepository.getBody(user.id).weightKg || 60;
    for (const m of metrics) HealthRepository.upsertMetric(user.id, m);
    ExerciseRepository.deleteSynced(user.id, provider, from, to);
    let imported = 0;
    for (const w of workouts) {
      const type = ExerciseRepository.findTypeByCode(w.exerciseCode);
      if (!type) continue;
      const log = WorkoutLog.create(user.id, w.date, type, w.durationMin, weight, null, `Đồng bộ từ ${adapter.displayName}`);
      log.source = 'HEALTH_SYNC';
      log.provider = provider;
      ExerciseRepository.insertWorkout(log);
      imported++;
    }
    HealthRepository.touchSync(user.id, provider);
    return { provider, simulated: adapter.isSimulated, from, to, metrics: metrics.length, workouts: imported, connections: this.connections(user.id) };
  },

  metrics(userId, { from, to }) {
    const end = check.date(to || todayISO());
    const start = check.date(from || addDays(end, -6));
    return HealthRepository.listMetrics(userId, start, end);
  },

  // ----- Số đo cơ thể & tiến trình -----
  addMeasurement(user, data) {
    const m = new BodyMeasurement({
      userId: user.id,
      measuredOn: check.date(data.measuredOn || todayISO()),
      weightKg: check.number(data.weightKg, 'Cân nặng', { min: 20, max: 350, optional: true }),
      bodyFatPct: check.number(data.bodyFatPct, '% mỡ', { min: 3, max: 70, optional: true }),
      waistCm: check.number(data.waistCm, 'Vòng eo', { min: 30, max: 250, optional: true }),
      hipCm: check.number(data.hipCm, 'Vòng hông', { min: 30, max: 250, optional: true }),
      chestCm: check.number(data.chestCm, 'Vòng ngực', { min: 30, max: 250, optional: true }),
      armCm: check.number(data.armCm, 'Vòng tay', { min: 10, max: 100, optional: true }),
      thighCm: check.number(data.thighCm, 'Vòng đùi', { min: 20, max: 150, optional: true }),
      note: check.string(data.note, 'Ghi chú', { min: 0, max: 200, optional: true }),
    });
    if (![m.weightKg, m.bodyFatPct, m.waistCm, m.hipCm, m.chestCm, m.armCm, m.thighCm].some((v) => v != null)) throw badRequest('Nhập ít nhất một chỉ số');
    const saved = MeasurementRepository.insert(m);
    // Số đo mới nhất cập nhật lại hồ sơ cơ thể => hạn mức được tính lại ở lần đọc sau
    const latest = MeasurementRepository.latest(user.id);
    if (latest?.id === saved.id && (m.weightKg || m.bodyFatPct)) {
      const body = ProfileRepository.getBody(user.id);
      if (body.isComplete()) {
        if (m.weightKg) body.weightKg = m.weightKg;
        if (m.bodyFatPct) body.bodyFatPct = m.bodyFatPct;
        ProfileRepository.saveBody(body);
      }
    }
    return saved;
  },

  /** Chuỗi số đo theo khoảng thời gian (tuần/tháng/quý/năm) cho đồ thị tiến trình. */
  progress(userId, { range = 'month' } = {}) {
    const days = RANGE_DAYS[range] ?? 30;
    const to = todayISO();
    const from = addDays(to, -(days - 1));
    const items = MeasurementRepository.list(userId, from, to);
    const first = items.find((i) => i.weightKg != null);
    const last = [...items].reverse().find((i) => i.weightKg != null);
    return {
      range,
      from,
      to,
      items,
      change: first && last ? { weightKg: Math.round((last.weightKg - first.weightKg) * 10) / 10, from: first.measuredOn, to: last.measuredOn } : null,
    };
  },

  deleteMeasurement(user, id) {
    const m = MeasurementRepository.findById(Number(id));
    if (!m) throw notFound();
    if (m.userId !== user.id) throw forbidden();
    MeasurementRepository.delete(m.id);
  },
};
