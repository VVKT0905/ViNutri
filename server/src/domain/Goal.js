import { normalizeText, parseJSON } from '../utils/common.js';
import { isLastLunarDay, solarToLunar } from './LunarCalendar.js';

/** Lịch ăn chay theo âm lịch: TWO = mùng 1 & rằm; FOUR = mùng 1, 14, rằm và ngày cuối tháng. */
export const VegetarianDays = Object.freeze({ NONE: 'Không', TWO: 'Mùng 1 & rằm', FOUR: 'Mùng 1, 14, rằm, cuối tháng' });

/** Mục tiêu dinh dưỡng + chế độ ăn đặc thù + bệnh lý cần quản lý. */
export class Goal {
  constructor({
    userId,
    goalType = 'MAINTAIN',
    targetWeightKg = null,
    weeklyRateKg = 0.5,
    conditions = [],
    dietType = 'NORMAL',
    eatingStart = '12:00',
    eatingEnd = '20:00',
    excludedKeywords = [],
    dailyBudgetVnd = 150000,
    vegetarianDays = 'NONE',
  }) {
    this.userId = userId;
    this.goalType = goalType;
    this.targetWeightKg = targetWeightKg;
    this.weeklyRateKg = weeklyRateKg;
    this.conditions = conditions;
    this.dietType = dietType;
    this.eatingStart = eatingStart;
    this.eatingEnd = eatingEnd;
    this.excludedKeywords = excludedKeywords;
    this.dailyBudgetVnd = dailyBudgetVnd;
    this.vegetarianDays = vegetarianDays;
  }

  /** Ngày dương lịch `iso` có phải ngày ăn chay theo lịch âm người dùng đăng ký không. */
  isVegetarianDay(iso) {
    if (this.vegetarianDays === 'NONE' || !iso) return false;
    const { day } = solarToLunar(iso);
    if (day === 1 || day === 15) return true;
    return this.vegetarianDays === 'FOUR' && (day === 14 || isLastLunarDay(iso));
  }

  hasCondition(code) {
    return this.conditions.includes(code);
  }

  /**
   * Mức điều chỉnh năng lượng so với TDEE (kcal/ngày).
   * 1 kg mỡ ≈ 7700 kcal => giảm 0.5 kg/tuần ≈ thâm hụt 550 kcal/ngày (tối đa 25% TDEE).
   */
  calorieAdjustment(tdee) {
    const perDay = (this.weeklyRateKg * 7700) / 7;
    switch (this.goalType) {
      case 'LOSE_WEIGHT':
        return -Math.min(perDay, tdee * 0.25);
      case 'GAIN_MUSCLE':
        return Math.min(Math.max(perDay, 250), 500);
      default:
        return 0;
    }
  }

  /** Tỷ lệ năng lượng Đạm / Tinh bột / Béo theo mục tiêu, chế độ ăn và bệnh lý. */
  macroSplit() {
    let split = { protein: 0.18, carbs: 0.55, fat: 0.27 }; // khuyến nghị chung cho người Việt
    if (this.goalType === 'LOSE_WEIGHT') split = { protein: 0.3, carbs: 0.4, fat: 0.3 };
    if (this.goalType === 'GAIN_MUSCLE') split = { protein: 0.27, carbs: 0.5, fat: 0.23 };

    if (this.dietType === 'KETO') split = { protein: 0.2, carbs: 0.05, fat: 0.75 };
    if (this.dietType === 'LOW_CARB') split = { protein: 0.3, carbs: 0.25, fat: 0.45 };

    if (this.hasCondition('DIABETES') && split.carbs > 0.45) split = { ...split, carbs: 0.45, fat: split.fat + (split.carbs - 0.45) };
    if (this.hasCondition('DYSLIPIDEMIA') && split.fat > 0.25 && this.dietType !== 'KETO') split = { ...split, fat: 0.25, carbs: split.carbs + (split.fat - 0.25) };
    if (this.hasCondition('GOUT') && split.protein > 0.15) split = { ...split, protein: 0.15, carbs: split.carbs + (split.protein - 0.15) };

    const total = split.protein + split.carbs + split.fat;
    return { protein: split.protein / total, carbs: split.carbs / total, fat: split.fat / total };
  }

  /** Tỷ lệ phân bổ năng lượng cho từng bữa. */
  mealDistribution() {
    if (this.dietType === 'INTERMITTENT_FASTING') return { BREAKFAST: 0, LUNCH: 0.4, SNACK: 0.15, DINNER: 0.45 };
    return { BREAKFAST: 0.25, LUNCH: 0.35, SNACK: 0.1, DINNER: 0.3 };
  }

  /** Với IF: kiểm tra giờ ăn có nằm trong khung cho phép. */
  isWithinEatingWindow(timeHM) {
    if (this.dietType !== 'INTERMITTENT_FASTING') return true;
    if (this.eatingStart <= this.eatingEnd) return timeHM >= this.eatingStart && timeHM <= this.eatingEnd;
    return timeHM >= this.eatingStart || timeHM <= this.eatingEnd; // khung qua đêm
  }

  /** Thực phẩm có nằm trong danh sách người dùng không ăn/dị ứng. */
  excludes(food) {
    if (!this.excludedKeywords.length) return false;
    const hay = normalizeText(`${food.name} ${food.aliases || ''}`);
    return this.excludedKeywords.some((k) => {
      const nk = normalizeText(k);
      return nk && hay.includes(nk);
    });
  }

  toJSON() {
    return {
      goalType: this.goalType,
      targetWeightKg: this.targetWeightKg,
      weeklyRateKg: this.weeklyRateKg,
      conditions: this.conditions,
      dietType: this.dietType,
      eatingStart: this.eatingStart,
      eatingEnd: this.eatingEnd,
      excludedKeywords: this.excludedKeywords,
      dailyBudgetVnd: this.dailyBudgetVnd,
      vegetarianDays: this.vegetarianDays,
      macroSplit: this.macroSplit(),
    };
  }

  static fromRow(row, userId) {
    if (!row) return new Goal({ userId });
    return new Goal({
      userId: row.user_id,
      goalType: row.goal_type,
      targetWeightKg: row.target_weight_kg,
      weeklyRateKg: row.weekly_rate_kg,
      conditions: parseJSON(row.conditions, []),
      dietType: row.diet_type,
      eatingStart: row.eating_start,
      eatingEnd: row.eating_end,
      excludedKeywords: parseJSON(row.excluded_keywords, []),
      dailyBudgetVnd: row.daily_budget_vnd,
      vegetarianDays: row.vegetarian_days ?? 'NONE',
    });
  }
}
