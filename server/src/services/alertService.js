import { NutritionAlert, DailySummary } from '../domain/Tracking.js';
import { NUTRIENT_META } from '../domain/NutrientProfile.js';
import { NutritionStandards } from '../domain/NutritionStandards.js';
import { AlertRepository, DiaryRepository } from '../repositories/trackingRepository.js';
import { ProfileService } from './profileService.js';
import { addDays, round, todayISO } from '../utils/common.js';
import { formatLunar, solarToLunar } from '../domain/LunarCalendar.js';

export const AlertService = {
  /**
   * Đánh giá một ngày: cảnh báo VƯỢT NGƯỠNG (đường, natri, béo bão hòa, cholesterol, năng lượng)
   * và cảnh báo BỆNH LÝ (gút: thực phẩm giàu purin).
   */
  evaluateDay(userId, date) {
    const { goal, target, settings } = ProfileService.getContext(userId);
    if (!target) return [];
    const entries = DiaryRepository.listByDate(userId, date);
    const summary = new DailySummary({ date, entries, target, countExerciseKcal: settings.countExerciseKcal });
    const t = summary.totals();
    const limits = NutritionStandards.dailyLimits(target, goal);
    const alerts = [];

    const checks = [
      ['sugar', t.sugar, limits.sugar],
      ['sodium', t.sodium, limits.sodium],
      ['satFat', t.satFat, limits.satFat],
      ['cholesterol', t.cholesterol, limits.cholesterol],
    ];
    for (const [key, value, limit] of checks) {
      if (limit > 0 && value > limit) alerts.push(NutritionAlert.excess(userId, date, key, NUTRIENT_META[key].label, value, limit, NUTRIENT_META[key].unit));
    }
    if (t.kcal > target.calories * 1.1) alerts.push(NutritionAlert.excess(userId, date, 'kcal', 'Năng lượng', t.kcal, target.calories, 'kcal'));

    const conditionAlerts = [];
    if (goal.hasCondition('GOUT')) {
      const purineGrams = entries.filter((e) => e.food.purine === 'HIGH').reduce((s, e) => s + e.grams, 0);
      if (purineGrams > limits.highPurineGrams) {
        conditionAlerts.push(
          new NutritionAlert({
            userId,
            alertDate: date,
            type: 'CONDITION',
            nutrient: 'purine',
            severity: purineGrams > 2 * limits.highPurineGrams ? 'DANGER' : 'WARNING',
            value: round(purineGrams, 0),
            limitValue: limits.highPurineGrams,
            message: `Bạn đã ăn ${round(purineGrams, 0)} g thực phẩm giàu purin (nội tạng, hải sản, nước dùng xương...). Người bị gút nên dưới ${limits.highPurineGrams} g/ngày.`,
          }),
        );
      }
    }
    if (goal.hasCondition('DIABETES')) {
      const highSugar = entries.filter((e) => e.food.nutrients.sugar > 12 && e.grams >= 50).map((e) => e.food.name);
      if (highSugar.length) {
        conditionAlerts.push(
          new NutritionAlert({
            userId,
            alertDate: date,
            type: 'CONDITION',
            nutrient: 'sugar_food',
            severity: 'WARNING',
            message: `Món nhiều đường không phù hợp người tiểu đường: ${[...new Set(highSugar)].slice(0, 4).join(', ')}.`,
          }),
        );
      }
    }

    if (goal.isVegetarianDay(date)) {
      const meat = [...new Set(entries.filter((e) => !e.food.isChay()).map((e) => e.food.name))];
      if (meat.length) {
        const l = solarToLunar(date);
        conditionAlerts.push(
          new NutritionAlert({
            userId,
            alertDate: date,
            type: 'CONDITION',
            nutrient: 'vegetarian_day',
            severity: 'INFO',
            message: `Hôm nay là ngày ${formatLunar(l)} âm lịch – ngày ăn chay bạn đã đăng ký, nhưng nhật ký có món mặn: ${meat.slice(0, 3).join(', ')}.`,
          }),
        );
      }
    }

    for (const a of [...alerts, ...conditionAlerts]) AlertRepository.upsert(a);
    AlertRepository.deleteStale(userId, date, 'EXCESS', alerts.map((a) => a.nutrient));
    AlertRepository.deleteStale(userId, date, 'CONDITION', conditionAlerts.map((a) => a.nutrient));
    return [...alerts, ...conditionAlerts];
  },

  /** Ghi món ngoài khung giờ ăn (nhịn ăn gián đoạn). */
  flagFasting(userId, date, timeHM, foodName) {
    AlertRepository.upsert(
      new NutritionAlert({
        userId,
        alertDate: date,
        type: 'FASTING',
        nutrient: 'eating_window',
        severity: 'INFO',
        message: `Bạn ghi "${foodName}" lúc ${timeHM}, ngoài khung giờ ăn của chế độ nhịn ăn gián đoạn.`,
      }),
    );
  },

  /**
   * Phát hiện THIẾU HỤT VI CHẤT KÉO DÀI: trung bình N ngày gần nhất (chỉ tính ngày có ghi nhật ký)
   * dưới 70% nhu cầu khuyến nghị (sắt, canxi, vitamin D, vitamin C, chất xơ).
   */
  checkDeficiencies(userId, today = todayISO()) {
    const { body, target } = ProfileService.getContext(userId);
    if (!target || !body.isComplete()) return [];
    const from = addDays(today, -(NutritionStandards.DEFICIENCY_WINDOW_DAYS - 1));
    const entries = DiaryRepository.listRange(userId, from, today);
    const days = new Set(entries.map((e) => e.logDate));
    if (days.size < NutritionStandards.MIN_LOGGED_DAYS) return [];
    const totals = entries.reduce((acc, e) => acc.add(e.nutrients()), entries[0].nutrients().scale(0));
    const avg = totals.scale(1 / days.size);
    const rda = { ...NutritionStandards.microRDA(body.gender, body.getAge(today)), fiber: target.fiberG };
    const found = [];
    for (const [key, need] of Object.entries(rda)) {
      if (avg[key] < need * NutritionStandards.DEFICIENCY_RATIO) {
        found.push(NutritionAlert.deficiency(userId, today, key, NUTRIENT_META[key].label, avg[key], need, NUTRIENT_META[key].unit, days.size));
      }
    }
    for (const a of found) AlertRepository.upsert(a);
    AlertRepository.deleteStale(userId, today, 'DEFICIENCY', found.map((a) => a.nutrient));
    return found;
  },

  list(userId, opts) {
    return { unread: AlertRepository.unreadCount(userId), items: AlertRepository.list(userId, opts) };
  },

  markRead(userId, id) {
    AlertRepository.markRead(userId, id);
  },

  markAllRead(userId) {
    AlertRepository.markAllRead(userId);
  },
};
