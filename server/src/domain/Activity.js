import { round } from '../utils/common.js';

/** Loại hình vận động với hệ số MET (Compendium of Physical Activities). */
export class ExerciseType {
  constructor({ id, code, name, category, met }) {
    Object.assign(this, { id, code, name, category, met });
  }

  /** Calo đốt cháy = MET × 3.5 × cân nặng (kg) / 200 × số phút (công thức ACSM). */
  caloriesFor(weightKg, minutes) {
    return (this.met * 3.5 * weightKg * minutes) / 200;
  }

  static fromRow(r) {
    return new ExerciseType({ id: r.id, code: r.code, name: r.name, category: r.category, met: r.met });
  }
}

/** Một buổi tập. */
export class WorkoutLog {
  constructor({ id = null, userId, logDate, exerciseType, durationMin, caloriesBurned, source = 'MANUAL', provider = null, note = null }) {
    Object.assign(this, { id, userId, logDate, exerciseType, durationMin, caloriesBurned, source, provider, note });
  }

  static create(userId, logDate, exerciseType, durationMin, weightKg, manualCalories = null, note = null) {
    const calories = manualCalories > 0 ? manualCalories : exerciseType.caloriesFor(weightKg || 60, durationMin);
    return new WorkoutLog({ userId, logDate, exerciseType, durationMin, caloriesBurned: round(calories, 0), note });
  }

  toJSON() {
    return {
      id: this.id,
      logDate: this.logDate,
      exerciseType: this.exerciseType && { id: this.exerciseType.id, name: this.exerciseType.name, category: this.exerciseType.category, met: this.exerciseType.met },
      durationMin: this.durationMin,
      caloriesBurned: this.caloriesBurned,
      source: this.source,
      provider: this.provider,
      note: this.note,
    };
  }
}

/** Liên kết tới nền tảng sức khỏe bên ngoài. */
export class HealthConnection {
  constructor({ id = null, userId, provider, status = 'CONNECTED', connectedAt = null, lastSyncAt = null }) {
    Object.assign(this, { id, userId, provider, status, connectedAt, lastSyncAt });
  }

  isConnected() {
    return this.status === 'CONNECTED';
  }

  static fromRow(r) {
    return new HealthConnection({ id: r.id, userId: r.user_id, provider: r.provider, status: r.status, connectedAt: r.connected_at, lastSyncAt: r.last_sync_at });
  }

  toJSON() {
    const { userId, ...rest } = this;
    return rest;
  }
}

/** Chỉ số sức khỏe theo ngày đồng bộ từ thiết bị (bước chân, nhịp tim...). */
export class HealthMetric {
  constructor({ metricDate, provider, steps = 0, avgHeartRate = null, restingHeartRate = null, activeKcal = 0 }) {
    Object.assign(this, { metricDate, provider, steps, avgHeartRate, restingHeartRate, activeKcal });
  }

  static fromRow(r) {
    return new HealthMetric({ metricDate: r.metric_date, provider: r.provider, steps: r.steps, avgHeartRate: r.avg_heart_rate, restingHeartRate: r.resting_heart_rate, activeKcal: r.active_kcal });
  }
}

/** Số đo cơ thể tại một thời điểm. */
export class BodyMeasurement {
  constructor({ id = null, userId, measuredOn, weightKg = null, bodyFatPct = null, waistCm = null, hipCm = null, chestCm = null, armCm = null, thighCm = null, note = null }) {
    Object.assign(this, { id, userId, measuredOn, weightKg, bodyFatPct, waistCm, hipCm, chestCm, armCm, thighCm, note });
  }

  /** Tỷ lệ eo/hông – chỉ báo mỡ nội tạng (nguy cơ khi > 0.9 nam, > 0.85 nữ). */
  waistToHipRatio() {
    return this.waistCm > 0 && this.hipCm > 0 ? round(this.waistCm / this.hipCm, 2) : null;
  }

  static fromRow(r) {
    return new BodyMeasurement({
      id: r.id,
      userId: r.user_id,
      measuredOn: r.measured_on,
      weightKg: r.weight_kg,
      bodyFatPct: r.body_fat_pct,
      waistCm: r.waist_cm,
      hipCm: r.hip_cm,
      chestCm: r.chest_cm,
      armCm: r.arm_cm,
      thighCm: r.thigh_cm,
      note: r.note,
    });
  }

  toJSON() {
    const { userId, ...rest } = this;
    return { ...rest, waistToHipRatio: this.waistToHipRatio() };
  }
}
