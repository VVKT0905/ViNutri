import { round } from '../utils/common.js';

export const NUTRIENT_KEYS = ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium', 'satFat', 'cholesterol', 'calcium', 'iron', 'vitaminD', 'vitaminC'];

export const NUTRIENT_META = {
  kcal: { label: 'Năng lượng', unit: 'kcal', column: 'kcal' },
  protein: { label: 'Chất đạm (Protein)', unit: 'g', column: 'protein' },
  carbs: { label: 'Tinh bột (Carbs)', unit: 'g', column: 'carbs' },
  fat: { label: 'Chất béo (Fat)', unit: 'g', column: 'fat' },
  fiber: { label: 'Chất xơ', unit: 'g', column: 'fiber' },
  sugar: { label: 'Đường', unit: 'g', column: 'sugar' },
  sodium: { label: 'Natri', unit: 'mg', column: 'sodium' },
  satFat: { label: 'Chất béo bão hòa', unit: 'g', column: 'sat_fat' },
  cholesterol: { label: 'Cholesterol', unit: 'mg', column: 'cholesterol' },
  calcium: { label: 'Canxi', unit: 'mg', column: 'calcium' },
  iron: { label: 'Sắt', unit: 'mg', column: 'iron' },
  vitaminD: { label: 'Vitamin D', unit: 'µg', column: 'vitamin_d' },
  vitaminC: { label: 'Vitamin C', unit: 'mg', column: 'vitamin_c' },
};

/**
 * Đối tượng giá trị (value object) chứa hàm lượng 13 chất dinh dưỡng.
 * Bất biến: mọi phép toán trả về đối tượng mới.
 */
export class NutrientProfile {
  constructor(values = {}) {
    for (const k of NUTRIENT_KEYS) this[k] = Number(values[k]) || 0;
    Object.freeze(this);
  }

  /** Nhân toàn bộ giá trị với hệ số (vd: 150 g => scale(1.5) từ giá trị /100 g). */
  scale(factor) {
    const out = {};
    for (const k of NUTRIENT_KEYS) out[k] = this[k] * factor;
    return new NutrientProfile(out);
  }

  add(other) {
    const out = {};
    for (const k of NUTRIENT_KEYS) out[k] = this[k] + (other?.[k] || 0);
    return new NutrientProfile(out);
  }

  subtract(other) {
    const out = {};
    for (const k of NUTRIENT_KEYS) out[k] = this[k] - (other?.[k] || 0);
    return new NutrientProfile(out);
  }

  static sum(list) {
    return list.reduce((acc, p) => acc.add(p), new NutrientProfile());
  }

  /** Tỷ lệ năng lượng từ đạm/tinh bột/béo (0..1). */
  energyRatio() {
    const p = this.protein * 4;
    const c = this.carbs * 4;
    const f = this.fat * 9;
    const total = p + c + f;
    if (!total) return { protein: 0, carbs: 0, fat: 0 };
    return { protein: p / total, carbs: c / total, fat: f / total };
  }

  rounded(decimals = 1) {
    const out = {};
    for (const k of NUTRIENT_KEYS) out[k] = round(this[k], k === 'kcal' || k === 'sodium' || k === 'cholesterol' || k === 'calcium' ? 0 : decimals);
    return out;
  }

  toJSON() {
    return this.rounded();
  }

  /** Đọc từ một dòng CSDL (cột snake_case). */
  static fromRow(row) {
    const out = {};
    for (const k of NUTRIENT_KEYS) out[k] = row[NUTRIENT_META[k].column];
    return new NutrientProfile(out);
  }

  /** Chuyển sang tham số SQL (cột snake_case). */
  toRow() {
    const out = {};
    for (const k of NUTRIENT_KEYS) out[NUTRIENT_META[k].column] = round(this[k], 3);
    return out;
  }
}
