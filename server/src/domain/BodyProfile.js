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

  /** Trẻ em & vị thành niên (< 18 tuổi): dùng công thức và hạn mức riêng. */
  isChild(onDate = todayISO()) {
    const age = this.getAge(onDate);
    return age != null && age < 18;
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
    // Trẻ em phải đánh giá theo BMI-theo-tuổi (biểu đồ tăng trưởng WHO), không dùng ngưỡng người lớn
    if (this.isChild()) return { code: 'CHILD', label: 'Trẻ em – đối chiếu biểu đồ tăng trưởng WHO' };
    if (bmi < 18.5) return { code: 'UNDERWEIGHT', label: 'Thiếu cân' };
    if (bmi < 23) return { code: 'NORMAL', label: 'Bình thường' };
    if (bmi < 25) return { code: 'OVERWEIGHT', label: 'Thừa cân' };
    if (bmi < 30) return { code: 'OBESE_I', label: 'Béo phì độ I' };
    return { code: 'OBESE_II', label: 'Béo phì độ II' };
  }

  /** Khoảng cân nặng lý tưởng ứng với BMI 18.5 – 22.9. */
  idealWeightRange() {
    if (!(this.heightCm > 0) || this.isChild()) return null;
    const h2 = (this.heightCm / 100) ** 2;
    return { min: round(18.5 * h2, 1), max: round(22.9 * h2, 1) };
  }

  /** Tên công thức BMR được áp dụng. */
  bmrFormula() {
    if (this.isChild()) return 'Schofield (FAO/WHO/UNU)';
    return this.bodyFatPct > 0 ? 'Katch-McArdle' : 'Mifflin-St Jeor';
  }

  /**
   * BMR (năng lượng chuyển hóa cơ bản, kcal/ngày).
   *  - Có % mỡ: Katch-McArdle  = 370 + 21.6 × khối nạc (kg)
   *  - Không:   Mifflin-St Jeor = 10W + 6.25H − 5A + 5 (nam) / −161 (nữ)
   */
  calcBMR() {
    if (!this.isComplete()) return null;
    if (this.isChild()) return this.#schofieldBMR();
    if (this.bodyFatPct > 0) {
      const leanMass = this.weightKg * (1 - this.bodyFatPct / 100);
      return 370 + 21.6 * leanMass;
    }
    const base = 10 * this.weightKg + 6.25 * this.heightCm - 5 * this.getAge();
    return this.gender === 'MALE' ? base + 5 : base - 161;
  }

  /**
   * Schofield (1985) theo cân nặng – FAO/WHO/UNU, Human energy requirements, Bảng 5.2:
   *   nam  <3: 59.512W − 30.4 | 3–10: 22.706W + 504.3 | 10–18: 17.686W + 658.2
   *   nữ   <3: 58.317W − 31.1 | 3–10: 20.315W + 485.9 | 10–18: 13.384W + 692.6
   */
  #schofieldBMR() {
    const age = this.getAge();
    const W = this.weightKg;
    const male = this.gender === 'MALE';
    if (age < 3) return male ? 59.512 * W - 30.4 : 58.317 * W - 31.1;
    if (age < 10) return male ? 22.706 * W + 504.3 : 20.315 * W + 485.9;
    return male ? 17.686 * W + 658.2 : 13.384 * W + 692.6;
  }

  activityFactor() {
    return (ActivityLevel[this.activityLevel] || ActivityLevel.LIGHT).factor;
  }

  /** TDEE = BMR × hệ số vận động (trẻ em × 1.01: năng lượng cho tăng trưởng, FAO/WHO/UNU 2004). */
  calcTDEE() {
    const bmr = this.calcBMR();
    if (bmr == null) return null;
    return bmr * this.activityFactor() * (this.isChild() ? 1.01 : 1);
  }

  summary() {
    const bmi = this.calcBMI();
    const bmr = this.calcBMR();
    const tdee = this.calcTDEE();
    return {
      age: this.getAge(),
      isChild: this.isChild(),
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
