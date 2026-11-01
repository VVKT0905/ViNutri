import { ActivityLevel } from './enums.js';
import { round, todayISO } from '../utils/common.js';

/** Hồ sơ chỉ số cơ thể + các công thức sinh học (BMI, BMR, TDEE). */
export class BodyProfile {
  constructor({ userId, gender = null, birthDate = null, heightCm = null, weightKg = null, bodyFatPct = null, activityLevel = 'LIGHT', updatedAt = null }) {
    this.userId = userId;
    this.gender = gender;
    this.birthDate = birthDate;
    this.heightCm = heightCm;
    this.weightKg = weightKg;
    this.bodyFatPct = bodyFatPct;
    this.activityLevel = activityLevel;
    this.updatedAt = updatedAt;
  }

  isComplete() {
    return !!(this.gender && this.birthDate && this.heightCm > 0 && this.weightKg > 0);
  }

  getAge(onDate = todayISO()) {
    if (!this.birthDate) return null;
    const [by, bm, bd] = this.birthDate.split('-').map(Number);
    const [y, m, d] = onDate.split('-').map(Number);
    let age = y - by;
    if (m < bm || (m === bm && d < bd)) age--;
    return age;
  }

  /** BMI = cân nặng (kg) / chiều cao² (m). */
  calcBMI() {
    if (!(this.heightCm > 0 && this.weightKg > 0)) return null;
    const h = this.heightCm / 100;
    return this.weightKg / (h * h);
  }

  /** Phân loại BMI theo chuẩn châu Á – Thái Bình Dương (WHO WPRO 2000). */
  classifyBMI() {
    const bmi = this.calcBMI();
    if (bmi == null) return null;
    if (bmi < 18.5) return { code: 'UNDERWEIGHT', label: 'Thiếu cân' };
    if (bmi < 23) return { code: 'NORMAL', label: 'Bình thường' };
    if (bmi < 25) return { code: 'OVERWEIGHT', label: 'Thừa cân' };
    if (bmi < 30) return { code: 'OBESE_I', label: 'Béo phì độ I' };
    return { code: 'OBESE_II', label: 'Béo phì độ II' };
  }

  /** Khoảng cân nặng lý tưởng ứng với BMI 18.5 – 22.9. */
  idealWeightRange() {
    if (!(this.heightCm > 0)) return null;
    const h2 = (this.heightCm / 100) ** 2;
    return { min: round(18.5 * h2, 1), max: round(22.9 * h2, 1) };
  }

  /** Tên công thức BMR được áp dụng. */
  bmrFormula() {
    return this.bodyFatPct > 0 ? 'Katch-McArdle' : 'Mifflin-St Jeor';
  }

  /**
   * BMR (năng lượng chuyển hóa cơ bản, kcal/ngày).
   *  - Có % mỡ: Katch-McArdle  = 370 + 21.6 × khối nạc (kg)
   *  - Không:   Mifflin-St Jeor = 10W + 6.25H − 5A + 5 (nam) / −161 (nữ)
   */
  calcBMR() {
    if (!this.isComplete()) return null;
    if (this.bodyFatPct > 0) {
      const leanMass = this.weightKg * (1 - this.bodyFatPct / 100);
      return 370 + 21.6 * leanMass;
    }
    const base = 10 * this.weightKg + 6.25 * this.heightCm - 5 * this.getAge();
    return this.gender === 'MALE' ? base + 5 : base - 161;
  }

  activityFactor() {
    return (ActivityLevel[this.activityLevel] || ActivityLevel.LIGHT).factor;
  }

  /** TDEE = BMR × hệ số vận động. */
  calcTDEE() {
    const bmr = this.calcBMR();
    return bmr == null ? null : bmr * this.activityFactor();
  }

  summary() {
    const bmi = this.calcBMI();
    const bmr = this.calcBMR();
    const tdee = this.calcTDEE();
    return {
      age: this.getAge(),
      bmi: bmi == null ? null : round(bmi, 1),
      bmiCategory: this.classifyBMI(),
      idealWeight: this.idealWeightRange(),
      bmr: bmr == null ? null : Math.round(bmr),
      bmrFormula: this.bmrFormula(),
      activityFactor: this.activityFactor(),
      tdee: tdee == null ? null : Math.round(tdee),
    };
  }

  toJSON() {
    return {
      gender: this.gender,
      birthDate: this.birthDate,
      heightCm: this.heightCm,
      weightKg: this.weightKg,
      bodyFatPct: this.bodyFatPct,
      activityLevel: this.activityLevel,
      updatedAt: this.updatedAt,
      isComplete: this.isComplete(),
      metrics: this.summary(),
    };
  }

  static fromRow(row, userId) {
    if (!row) return new BodyProfile({ userId });
    return new BodyProfile({
      userId: row.user_id,
      gender: row.gender,
      birthDate: row.birth_date,
      heightCm: row.height_cm,
      weightKg: row.weight_kg,
      bodyFatPct: row.body_fat_pct,
      activityLevel: row.activity_level,
      updatedAt: row.updated_at,
    });
  }
}
