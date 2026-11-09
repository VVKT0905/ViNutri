import { round } from '../utils/common.js';

/** Hạn mức dinh dưỡng mỗi ngày (đề xuất tự động hoặc tùy chỉnh). */
export class NutritionTarget {
  constructor({ userId, calories, proteinG, carbsG, fatG, fiberG, sugarMaxG, sodiumMaxMg, satFatMaxG, waterMl, isCustom = false, updatedAt = null }) {
    Object.assign(this, { userId, calories, proteinG, carbsG, fatG, fiberG, sugarMaxG, sodiumMaxMg, satFatMaxG, waterMl, isCustom, updatedAt });
  }

  /**
   * Đề xuất hạn mức từ hồ sơ cơ thể + mục tiêu.
   * calories = TDEE + điều chỉnh mục tiêu (không thấp hơn 1200 kcal nữ / 1500 kcal nam)
   * macro (g) = calories × tỷ lệ / (4 kcal/g đạm, tinh bột | 9 kcal/g béo)
   */
  static recommend(profile, goal) {
    if (!profile.isComplete()) return null;
    if (profile.isChild()) return NutritionTarget.#recommendChild(profile, goal);
    const tdee = profile.calcTDEE();
    const minKcal = profile.gender === 'MALE' ? 1500 : 1200;
    let calories = goal.goalType === 'MANAGE_CONDITION' && profile.calcBMI() >= 23 ? tdee - 300 : tdee + goal.calorieAdjustment(tdee);
    calories = Math.max(minKcal, calories);

    const split = goal.macroSplit();
    let proteinG = (calories * split.protein) / 4;
    let carbsG = (calories * split.carbs) / 4;
    const fatG = (calories * split.fat) / 9;

    // Tăng cơ: đảm bảo tối thiểu 1.6 g đạm/kg, bù trừ vào tinh bột
    if (goal.goalType === 'GAIN_MUSCLE') {
      const minProtein = 1.6 * profile.weightKg;
      if (proteinG < minProtein) {
        carbsG -= minProtein - proteinG;
        proteinG = minProtein;
      }
    }

    const dyslip = goal.hasCondition('DYSLIPIDEMIA');
    const diabetic = goal.hasCondition('DIABETES');
    return new NutritionTarget({
      userId: profile.userId,
      calories: Math.round(calories),
      proteinG: round(proteinG, 0),
      carbsG: round(Math.max(carbsG, 20), 0),
      fatG: round(fatG, 0),
      fiberG: round(Math.max(25, (14 * calories) / 1000), 0),
      sugarMaxG: diabetic || goal.dietType === 'KETO' ? 25 : 50,
      sodiumMaxMg: dyslip || diabetic ? 1500 : 2000,
      satFatMaxG: round((calories * (dyslip ? 0.07 : 0.1)) / 9, 0),
      waterMl: Math.round((profile.weightKg * 35) / 50) * 50 + (['ACTIVE', 'VERY_ACTIVE'].includes(profile.activityLevel) ? 500 : 0),
      isCustom: false,
    });
  }

  /**
   * Trẻ em (< 18 tuổi): năng lượng = TDEE (không thâm hụt – trẻ đang lớn, không áp sàn người lớn).
   *  - Natri tối đa: 2000 mg × (nhu cầu năng lượng trẻ / 2000) với 2–15 tuổi (WHO 2012).
   *  - Đường tự do < 10% năng lượng (WHO 2015). Xơ 14 g/1000 kcal (IOM).
   *  - Nước uống (IOM, AI từ đồ uống): ≤3 tuổi 900 ml, 4–8 tuổi 1200 ml, 9–13 tuổi nam 1800 / nữ 1600 ml.
   */
  static #recommendChild(profile, goal) {
    const age = profile.getAge();
    const calories = Math.round(profile.calcTDEE());
    const split = goal.macroSplit();
    const dyslip = goal.hasCondition('DYSLIPIDEMIA');
    const sodiumMaxMg = age <= 15 ? Math.round(2000 * Math.min(1, calories / 2000)) : goal.hasCondition('DIABETES') || dyslip ? 1500 : 2000;
    const adultWater = Math.round((profile.weightKg * 35) / 50) * 50;
    const waterMl = age <= 3 ? 900 : age <= 8 ? 1200 : age <= 13 ? (profile.gender === 'MALE' ? 1800 : 1600) : adultWater;
    return new NutritionTarget({
      userId: profile.userId,
      calories,
      proteinG: round((calories * split.protein) / 4, 0),
      carbsG: round(Math.max((calories * split.carbs) / 4, 20), 0),
      fatG: round((calories * split.fat) / 9, 0),
      fiberG: Math.round((14 * calories) / 1000),
      sugarMaxG: Math.round((calories * 0.1) / 4),
      sodiumMaxMg,
      satFatMaxG: round((calories * (dyslip ? 0.07 : 0.1)) / 9, 0),
      waterMl,
      isCustom: false,
    });
  }

  macroPercents() {
    const p = this.proteinG * 4;
    const c = this.carbsG * 4;
    const f = this.fatG * 9;
    const t = p + c + f || 1;
    return { protein: round((p / t) * 100, 0), carbs: round((c / t) * 100, 0), fat: round((f / t) * 100, 0) };
  }

  toJSON() {
    const { userId, ...rest } = this;
    return { ...rest, macroPercents: this.macroPercents() };
  }

  toRow() {
    return {
      user_id: this.userId,
      calories: this.calories,
      protein_g: this.proteinG,
      carbs_g: this.carbsG,
      fat_g: this.fatG,
      fiber_g: this.fiberG,
      sugar_max_g: this.sugarMaxG,
      sodium_max_mg: this.sodiumMaxMg,
      sat_fat_max_g: this.satFatMaxG,
      water_ml: this.waterMl,
      is_custom: this.isCustom ? 1 : 0,
    };
  }

  static fromRow(row) {
    if (!row) return null;
    return new NutritionTarget({
      userId: row.user_id,
      calories: row.calories,
      proteinG: row.protein_g,
      carbsG: row.carbs_g,
      fatG: row.fat_g,
      fiberG: row.fiber_g,
      sugarMaxG: row.sugar_max_g,
      sodiumMaxMg: row.sodium_max_mg,
      satFatMaxG: row.sat_fat_max_g,
      waterMl: row.water_ml,
      isCustom: !!row.is_custom,
      updatedAt: row.updated_at,
    });
  }
}
