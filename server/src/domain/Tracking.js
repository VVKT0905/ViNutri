import { NutrientProfile } from './NutrientProfile.js';
import { MEAL_TYPES } from './enums.js';
import { round } from '../utils/common.js';

/** Một lần ghi món ăn vào nhật ký. */
export class DiaryEntry {
  constructor({ id = null, userId, logDate, mealType, food, quantity, unit, grams, source = 'MANUAL', loggedAt = null, familyMealId = null }) {
    Object.assign(this, { id, userId, logDate, mealType, food, quantity, unit, grams, source, loggedAt, familyMealId });
  }

  nutrients() {
    return this.food.nutrientsFor(this.grams);
  }

  toJSON() {
    return {
      id: this.id,
      logDate: this.logDate,
      mealType: this.mealType,
      quantity: this.quantity,
      unit: this.unit,
      grams: round(this.grams, 1),
      source: this.source,
      loggedAt: this.loggedAt,
      familyMealId: this.familyMealId,
      food: { id: this.food.id, name: this.food.name, brand: this.food.brand, unit: this.food.unit, servingG: this.food.servingG, servingLabel: this.food.servingLabel, kind: this.food.kind },
      nutrients: this.nutrients(),
    };
  }
}

/** Một lần uống nước. */
export class WaterLog {
  constructor({ id = null, userId, logDate, amountMl, loggedAt = null }) {
    Object.assign(this, { id, userId, logDate, amountMl, loggedAt });
  }

  static fromRow(r) {
    return new WaterLog({ id: r.id, userId: r.user_id, logDate: r.log_date, amountMl: r.amount_ml, loggedAt: r.logged_at });
  }

  toJSON() {
    return { id: this.id, logDate: this.logDate, amountMl: this.amountMl, loggedAt: this.loggedAt };
  }
}

/** Tổng hợp dinh dưỡng của một ngày, so sánh với hạn mức. */
export class DailySummary {
  constructor({ date, entries = [], waterLogs = [], workouts = [], target = null, countExerciseKcal = true }) {
    Object.assign(this, { date, entries, waterLogs, workouts, target, countExerciseKcal });
  }

  totals() {
    return NutrientProfile.sum(this.entries.map((e) => e.nutrients()));
  }

  waterMl() {
    return this.waterLogs.reduce((s, w) => s + w.amountMl, 0);
  }

  burnedKcal() {
    return this.workouts.reduce((s, w) => s + w.caloriesBurned, 0);
  }

  /** Ngân sách năng lượng = hạn mức + (calo đốt khi tập nếu bật). */
  calorieBudget() {
    if (!this.target) return null;
    return this.target.calories + (this.countExerciseKcal ? this.burnedKcal() : 0);
  }

  byMeal() {
    const out = {};
    for (const m of MEAL_TYPES) {
      const items = this.entries.filter((e) => e.mealType === m);
      out[m] = { entries: items, totals: NutrientProfile.sum(items.map((e) => e.nutrients())) };
    }
    return out;
  }

  remaining() {
    if (!this.target) return null;
    const t = this.totals();
    return {
      kcal: Math.round(this.calorieBudget() - t.kcal),
      protein: round(this.target.proteinG - t.protein, 0),
      carbs: round(this.target.carbsG - t.carbs, 0),
      fat: round(this.target.fatG - t.fat, 0),
      fiber: round(this.target.fiberG - t.fiber, 0),
      sugar: round(this.target.sugarMaxG - t.sugar, 0),
      sodium: Math.round(this.target.sodiumMaxMg - t.sodium),
      satFat: round(this.target.satFatMaxG - t.satFat, 0),
      waterMl: Math.round(this.target.waterMl - this.waterMl()),
    };
  }

  /** Phần trăm hoàn thành so với hạn mức. */
  progress() {
    if (!this.target) return null;
    const t = this.totals();
    const pct = (v, max) => (max > 0 ? Math.round((v / max) * 100) : 0);
    return {
      kcal: pct(t.kcal, this.calorieBudget()),
      protein: pct(t.protein, this.target.proteinG),
      carbs: pct(t.carbs, this.target.carbsG),
      fat: pct(t.fat, this.target.fatG),
      fiber: pct(t.fiber, this.target.fiberG),
      sugar: pct(t.sugar, this.target.sugarMaxG),
      sodium: pct(t.sodium, this.target.sodiumMaxMg),
      satFat: pct(t.satFat, this.target.satFatMaxG),
      water: pct(this.waterMl(), this.target.waterMl),
    };
  }

  toJSON() {
    const meals = this.byMeal();
    return {
      date: this.date,
      totals: this.totals(),
      meals: Object.fromEntries(Object.entries(meals).map(([k, v]) => [k, { entries: v.entries, totals: v.totals }])),
      waterMl: this.waterMl(),
      waterLogs: this.waterLogs,
      burnedKcal: Math.round(this.burnedKcal()),
      calorieBudget: this.calorieBudget(),
      target: this.target,
      remaining: this.remaining(),
      progress: this.progress(),
    };
  }
}

/** Cảnh báo dinh dưỡng (vượt ngưỡng, thiếu hụt, bệnh lý, ngoài khung giờ ăn). */
export class NutritionAlert {
  constructor({ id = null, userId, alertDate, type, nutrient, severity, value = null, limitValue = null, message, isRead = false, createdAt = null }) {
    Object.assign(this, { id, userId, alertDate, type, nutrient, severity, value, limitValue, message, isRead, createdAt });
  }

  static excess(userId, date, nutrient, label, value, limit, unit) {
    const ratio = value / limit;
    return new NutritionAlert({
      userId,
      alertDate: date,
      type: 'EXCESS',
      nutrient,
      severity: ratio >= 1.3 ? 'DANGER' : 'WARNING',
      value: round(value, 1),
      limitValue: round(limit, 1),
      message: `${label} hôm nay ${round(value, 0)} ${unit}, vượt hạn mức ${round(limit, 0)} ${unit} (${Math.round(ratio * 100)}%).`,
    });
  }

  static deficiency(userId, date, nutrient, label, avg, rda, unit, days) {
    return new NutritionAlert({
      userId,
      alertDate: date,
      type: 'DEFICIENCY',
      nutrient,
      severity: avg / rda < 0.5 ? 'DANGER' : 'WARNING',
      value: round(avg, 1),
      limitValue: rda,
      message: `Thiếu ${label.toLowerCase()} kéo dài: trung bình ${round(avg, 1)} ${unit}/ngày trong ${days} ngày qua, chỉ đạt ${Math.round((avg / rda) * 100)}% nhu cầu (${rda} ${unit}).`,
    });
  }

  markRead() {
    this.isRead = true;
  }

  static fromRow(r) {
    return new NutritionAlert({
      id: r.id,
      userId: r.user_id,
      alertDate: r.alert_date,
      type: r.type,
      nutrient: r.nutrient,
      severity: r.severity,
      value: r.value,
      limitValue: r.limit_value,
      message: r.message,
      isRead: !!r.is_read,
      createdAt: r.created_at,
    });
  }

  toJSON() {
    const { userId, ...rest } = this;
    return rest;
  }
}
