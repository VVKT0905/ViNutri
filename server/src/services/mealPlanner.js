import { MealPlanItem } from '../domain/MealPlan.js';
import { NutrientProfile } from '../domain/NutrientProfile.js';
import { addDays, clamp, normalizeText } from '../utils/common.js';

export const MEAL_ORDER = ['BREAKFAST', 'LUNCH', 'SNACK', 'DINNER'];

/**
 * THUẬT TOÁN GỢI Ý THỰC ĐƠN (luật + tham lam)
 * ------------------------------------------------------------
 * B1. Lọc ứng viên theo LUẬT: đúng bữa, hợp chế độ ăn (Keto/Vegan/Low-carb),
 *     không xung đột bệnh lý (tiểu đường/gút/mỡ máu), không nằm trong danh sách kiêng,
 *     và vào NGÀY CHAY theo âm lịch (mùng 1, rằm...) thì chỉ món chay.
 * B2. Chia năng lượng ngày theo tỷ lệ bữa (sáng 25%, trưa 35%, phụ 10%, tối 30%; IF: trưa 40/phụ 15/tối 45).
 * B3. Với từng bữa (theo thứ tự), thử các "khuôn bữa" (vd: [cơm + món mặn + rau/canh] hoặc [món một tô + rau]);
 *     mỗi khuôn chọn THAM LAM từng thành phần có điểm phạt nhỏ nhất.
 * B4. Co giãn khẩu phần các thành phần linh hoạt (cơm, món chính) để khớp năng lượng mục tiêu của bữa.
 * B5. Điểm phạt = 3×|lệch kcal| + lệch macro + vượt ngân sách + lặp món (cùng ngày / 2 ngày gần; cơm không tính) + nhiễu nhỏ.
 * B6. Sau mỗi bữa, cập nhật phần năng lượng & macro còn lại của ngày => bữa sau tự BÙ phần thiếu/thừa.
 */
export class MealPlanner {
  /**
   * @param {object} p
   * @param {import('../domain/Food.js').Recipe[]} p.recipes
   * @param {import('../domain/Food.js').Food[]} p.basics  thực phẩm đơn (cơm, trái cây, sữa, hạt)
   * @param {import('../domain/Goal.js').Goal} p.goal
   * @param {import('../domain/NutritionTarget.js').NutritionTarget} p.target
   * @param {() => number} p.random  hàm ngẫu nhiên có hạt giống
   */
  constructor({ recipes, basics, goal, target, random }) {
    this.goal = goal;
    this.target = target;
    this.random = random;
    this.recipes = recipes;
    this.basics = basics;
    this.pools = this.#buildPools(false);
    // Cơm/tinh bột chính ăn hằng ngày là bình thường => không phạt lặp món
    this.stapleIds = new Set(this.pools.staples.map((f) => f.id));
    this.chayPools = null; // dựng khi cần (người dùng có lịch ăn chay)
  }

  // ---------- B1: lọc ứng viên ----------
  isAllowed(food, date = null) {
    const diet = this.goal.dietType === 'INTERMITTENT_FASTING' ? 'NORMAL' : this.goal.dietType;
    if (!food.fitsDiet(diet) || food.conflictsWith(this.goal.conditions).length > 0 || this.goal.excludes(food)) return false;
    return !date || !this.goal.isVegetarianDay(date) || food.isChay();
  }

  /** Bộ ứng viên dùng cho một ngày (ngày chay => chỉ món chay). */
  poolsFor(date = null) {
    if (!date || !this.goal.isVegetarianDay(date)) return this.pools;
    if (!this.chayPools) this.chayPools = this.#buildPools(true);
    return this.chayPools;
  }

  #buildPools(chay) {
    const ok = (f) => this.isAllowed(f) && (!chay || f.isChay());
    const recipes = this.recipes;
    const basics = this.basics;
    const byRole = (role, meal) => recipes.filter((r) => r.role === role && (!meal || r.mealTypes.includes(meal)) && ok(r));
    const has = (f, words) => words.some((w) => normalizeText(f.name).includes(w));
    const diabetic = this.goal.hasCondition('DIABETES');
    const staples = basics.filter((f) => has(f, diabetic ? ['com gao lut', 'khoai lang'] : ['com trang', 'com gao lut', 'khoai lang']) && ok(f));
    const fruits = basics.filter((f) => f.category === 'Trái cây' && !has(f, ['sau rieng', 'mit']) && ok(f));
    const dairy = basics.filter((f) => has(f, ['sua chua', 'sua tuoi khong duong', 'sua dau nanh']) && ok(f));
    const nuts = basics.filter((f) => has(f, ['hat dieu', 'hanh nhan', 'dau phong']) && ok(f));
    const pools = { staples, fruits, dairy, nuts };
    for (const meal of MEAL_ORDER) {
      pools[meal] = {
        ONE_DISH: byRole('ONE_DISH', meal),
        PROTEIN: byRole('PROTEIN', meal === 'BREAKFAST' ? null : meal),
        VEG: byRole('VEG'),
        SOUP: byRole('SOUP'),
        SNACK: byRole('SNACK'),
      };
    }
    return pools;
  }

  /** Các khuôn bữa: mỗi slot = [nhóm ứng viên, hệ số co giãn min, max]. */
  templatesFor(meal, date = null) {
    const P = this.poolsFor(date);
    const p = P[meal];
    const lowCarb = ['KETO', 'LOW_CARB'].includes(this.goal.dietType);
    if (meal === 'SNACK') {
      return [[[P.fruits, 0.5, 1.5]], [[p.SNACK, 0.75, 1.25]], [[P.dairy, 0.5, 1.5]], [[P.nuts, 0.5, 1.2]]];
    }
    if (meal === 'BREAKFAST') {
      return [
        [[p.ONE_DISH, 0.6, 1.4]],
        [[P.staples, 0.5, 1.5], [p.PROTEIN, 0.6, 1.4]],
        [[P.dairy, 0.5, 1.5], [P.fruits, 0.5, 1.5]],
        ...(lowCarb ? [[[p.PROTEIN, 0.75, 1.6], [p.VEG, 0.8, 1.2]]] : []),
      ];
    }
    const withRice = [[P.staples, 0.4, 2.0], [p.PROTEIN, 0.75, 1.5], [p.VEG, 0.8, 1.2], [p.SOUP, 0.8, 1.2]];
    const noRice = [[p.PROTEIN, 0.75, 1.8], [p.VEG, 0.8, 1.5], [p.SOUP, 0.8, 1.2]];
    if (this.goal.dietType === 'KETO') return [noRice];
    if (this.goal.dietType === 'LOW_CARB') return [noRice, [[P.staples, 0.4, 0.7], [p.PROTEIN, 0.75, 1.6], [p.VEG, 0.8, 1.4]]];
    return [withRice, [[p.ONE_DISH, 0.6, 1.4], [p.VEG, 0.8, 1.2]], [[p.ONE_DISH, 0.6, 1.4], [P.fruits, 0.5, 1.2]]];
  }

  /** Các bữa trong ngày theo thứ tự ăn (bỏ bữa có tỷ lệ 0, vd bữa sáng khi nhịn ăn gián đoạn). */
  meals() {
    const dist = this.goal.mealDistribution();
    return MEAL_ORDER.filter((m) => dist[m] > 0);
  }

  /** Phần còn lại của ngày lúc bắt đầu (năng lượng, macro, ngân sách). */
  dayBudget(budgetVnd = 0) {
    return { kcal: this.target.calories, protein: this.target.proteinG, carbs: this.target.carbsG, fat: this.target.fatG, price: budgetVnd };
  }

  /** B6: mục tiêu cho bữa `meal` = phần còn lại × (tỷ lệ bữa / tổng tỷ lệ các bữa chưa ăn). */
  mealTarget(meal, remaining, shareLeft) {
    const share = this.goal.mealDistribution()[meal] / Math.max(shareLeft, 1e-9);
    return {
      kcal: Math.max(80, remaining.kcal * share),
      protein: Math.max(0, remaining.protein * share),
      carbs: Math.max(0, remaining.carbs * share),
      fat: Math.max(0, remaining.fat * share),
      price: Math.max(0, remaining.price * share),
    };
  }

  /** Trừ các món vừa chọn khỏi phần còn lại của ngày. */
  static consume(remaining, items) {
    const r = { ...remaining };
    for (const it of items) {
      const n = it.food.nutrientsFor(it.grams);
      r.kcal -= n.kcal;
      r.protein -= n.protein;
      r.carbs -= n.carbs;
      r.fat -= n.fat;
      r.price -= it.food.priceFor(it.grams);
    }
    return r;
  }

  // ---------- Sinh thực đơn nhiều ngày ----------
  generate({ startDate, days, budgetVnd }) {
    const dist = this.goal.mealDistribution();
    const meals = this.meals();
    const usage = { usedToday: new Set(), history: [], counts: new Map() };
    const items = [];

    for (let d = 0; d < days; d++) {
      const date = addDays(startDate, d);
      usage.usedToday = new Set();
      let remaining = this.dayBudget(budgetVnd);
      let shareLeft = meals.reduce((s, m) => s + dist[m], 0);

      for (const meal of meals) {
        const chosen = this.planMeal(meal, this.mealTarget(meal, remaining, shareLeft), usage, date);
        for (const c of chosen) {
          items.push(new MealPlanItem({ planDate: date, mealType: meal, food: c.food, grams: c.grams }));
          this.recordUse(usage, c.food);
        }
        remaining = MealPlanner.consume(remaining, chosen);
        shareLeft -= dist[meal];
      }
      usage.history.push({ date, foodIds: usage.usedToday });
    }
    return items;
  }

  recordUse(usage, food) {
    usage.usedToday.add(food.id);
    usage.counts.set(food.id, (usage.counts.get(food.id) || 0) + 1);
  }

  /** B3–B5: chọn khuôn bữa có điểm phạt thấp nhất. */
  planMeal(meal, target, usage, date = null) {
    let best = null;
    for (const template of this.templatesFor(meal, date)) {
      if (template.some(([pool]) => !pool || pool.length === 0)) continue;
      const combo = [];
      for (const [pool, minF, maxF] of template) {
        let bestPick = null;
        for (const food of pool) {
          if (combo.some((c) => c.food.id === food.id)) continue;
          const trial = this.fitPortions([...combo, { food, minF, maxF }], target);
          const s = this.score(trial, target, usage);
          if (!bestPick || s < bestPick.score) bestPick = { food, minF, maxF, score: s };
        }
        if (bestPick) combo.push({ food: bestPick.food, minF: bestPick.minF, maxF: bestPick.maxF });
      }
      if (!combo.length) continue;
      const fitted = this.fitPortions(combo, target);
      const s = this.score(fitted, target, usage);
      if (!best || s < best.score) best = { combo: fitted, score: s };
    }
    return best ? best.combo : [];
  }

  /**
   * B4: co giãn khẩu phần trong [min, max] × khẩu phần chuẩn để tổng kcal sát mục tiêu.
   * @param {Array<{food, minF:number, maxF:number}>} combo
   * @returns {Array<{food, grams:number, minF:number, maxF:number}>}
   */
  fitPortions(combo, target) {
    const base = combo.map((c) => ({ ...c, factor: 1 }));
    const kcalAt = (arr) => arr.reduce((s, c) => s + c.food.nutrientsFor(c.food.servingG * c.factor).kcal, 0);
    for (let iter = 0; iter < 3; iter++) {
      const total = kcalAt(base);
      if (total <= 0) break;
      const ratio = target.kcal / total;
      if (Math.abs(ratio - 1) < 0.03) break;
      for (const c of base) c.factor = clamp(c.factor * ratio, c.minF, c.maxF);
    }
    return base.map((c) => {
      const raw = c.food.servingG * c.factor;
      const grams = c.food.kind === 'DISH' ? Math.max(0.25, Math.round(c.factor * 4) / 4) * c.food.servingG : Math.max(10, Math.round(raw / 10) * 10);
      return { food: c.food, grams, minF: c.minF, maxF: c.maxF };
    });
  }

  /** B5: hàm điểm phạt (càng nhỏ càng tốt). */
  score(combo, target, { usedToday, history, counts }) {
    const n = NutrientProfile.sum(combo.map((c) => c.food.nutrientsFor(c.grams)));
    const price = combo.reduce((s, c) => s + c.food.priceFor(c.grams), 0);
    const kt = Math.max(target.kcal, 1);
    let s = 3 * (Math.abs(n.kcal - target.kcal) / kt);
    s += (Math.abs(n.protein - target.protein) * 4 + Math.abs(n.carbs - target.carbs) * 4 + Math.abs(n.fat - target.fat) * 9) / kt;
    if (target.price > 0 && price > target.price) s += (price - target.price) / target.price;
    if (this.goal.hasCondition('DYSLIPIDEMIA')) s += (n.satFat * 9) / kt;
    for (const c of combo) {
      if (this.stapleIds.has(c.food.id)) continue;
      if (usedToday.has(c.food.id)) s += c.food.kind === 'DISH' ? 1.5 : 0.3;
      const recent = history.slice(-2).some((h) => h.foodIds.has(c.food.id));
      if (recent && c.food.kind === 'DISH') s += 0.45;
      s += 0.08 * (counts.get(c.food.id) || 0);
    }
    return s + this.random() * 0.25;
  }
}
