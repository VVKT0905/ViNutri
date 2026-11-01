import { MealPlanItem } from '../domain/MealPlan.js';
import { NutrientProfile } from '../domain/NutrientProfile.js';
import { addDays, clamp, normalizeText } from '../utils/common.js';

/**
 * THUẬT TOÁN GỢI Ý THỰC ĐƠN (luật + tham lam)
 * ------------------------------------------------------------
 * B1. Lọc ứng viên theo LUẬT: đúng bữa, hợp chế độ ăn (Keto/Vegan/Low-carb),
 *     không xung đột bệnh lý (tiểu đường/gút/mỡ máu), không nằm trong danh sách kiêng.
 * B2. Chia năng lượng ngày theo tỷ lệ bữa (sáng 25%, trưa 35%, phụ 10%, tối 30%; IF: trưa 40/phụ 15/tối 45).
 * B3. Với từng bữa (theo thứ tự), thử các "khuôn bữa" (vd: [cơm + món mặn + rau/canh] hoặc [món một tô + rau]);
 *     mỗi khuôn chọn THAM LAM từng thành phần có điểm phạt nhỏ nhất.
 * B4. Co giãn khẩu phần các thành phần linh hoạt (cơm, món chính) để khớp năng lượng mục tiêu của bữa.
 * B5. Điểm phạt = 3×|lệch kcal| + lệch macro + vượt ngân sách + lặp món (cùng ngày / 2 ngày gần) + nhiễu ngẫu nhiên nhỏ.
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
    this.pools = this.#buildPools(recipes, basics);
  }

  // ---------- B1: lọc ứng viên ----------
  isAllowed(food) {
    const diet = this.goal.dietType === 'INTERMITTENT_FASTING' ? 'NORMAL' : this.goal.dietType;
    return food.fitsDiet(diet) && food.conflictsWith(this.goal.conditions).length === 0 && !this.goal.excludes(food);
  }

  #buildPools(recipes, basics) {
    const ok = (f) => this.isAllowed(f);
    const byRole = (role, meal) => recipes.filter((r) => r.role === role && (!meal || r.mealTypes.includes(meal)) && ok(r));
    const has = (f, words) => words.some((w) => normalizeText(f.name).includes(w));
    const diabetic = this.goal.hasCondition('DIABETES');
    const staples = basics.filter((f) => has(f, diabetic ? ['com gao lut', 'khoai lang'] : ['com trang', 'com gao lut', 'khoai lang']) && ok(f));
    const fruits = basics.filter((f) => f.category === 'Trái cây' && !has(f, ['sau rieng', 'mit']) && ok(f));
    const dairy = basics.filter((f) => has(f, ['sua chua', 'sua tuoi khong duong', 'sua dau nanh']) && ok(f));
    const nuts = basics.filter((f) => has(f, ['hat dieu', 'hanh nhan', 'dau phong']) && ok(f));
    const pools = { staples, fruits, dairy, nuts };
    for (const meal of ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK']) {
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
  templatesFor(meal) {
    const p = this.pools[meal];
    const P = this.pools;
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

  // ---------- Sinh thực đơn nhiều ngày ----------
  generate({ startDate, days, budgetVnd }) {
    const dist = this.goal.mealDistribution();
    const meals = ['BREAKFAST', 'LUNCH', 'SNACK', 'DINNER'].filter((m) => dist[m] > 0);
    const history = []; // [{date, foodIds:Set}]
    const counts = new Map();
    const items = [];

    for (let d = 0; d < days; d++) {
      const date = addDays(startDate, d);
      const usedToday = new Set();
      let remaining = { kcal: this.target.calories, protein: this.target.proteinG, carbs: this.target.carbsG, fat: this.target.fatG, price: budgetVnd };
      let shareLeft = meals.reduce((s, m) => s + dist[m], 0);

      for (const meal of meals) {
        const share = dist[meal] / shareLeft; // B6: bữa sau nhận phần còn lại theo tỷ lệ
        const mealTarget = {
          kcal: Math.max(80, remaining.kcal * share),
          protein: Math.max(0, remaining.protein * share),
          carbs: Math.max(0, remaining.carbs * share),
          fat: Math.max(0, remaining.fat * share),
          price: Math.max(0, remaining.price * share),
        };
        const chosen = this.planMeal(meal, mealTarget, { usedToday, history, counts });
        for (const c of chosen) {
          const item = new MealPlanItem({ planDate: date, mealType: meal, food: c.food, grams: c.grams });
          items.push(item);
          usedToday.add(c.food.id);
          counts.set(c.food.id, (counts.get(c.food.id) || 0) + 1);
          const n = item.nutrients();
          remaining = { kcal: remaining.kcal - n.kcal, protein: remaining.protein - n.protein, carbs: remaining.carbs - n.carbs, fat: remaining.fat - n.fat, price: remaining.price - item.price() };
        }
        shareLeft -= dist[meal];
      }
      history.push({ date, foodIds: usedToday });
    }
    return items;
  }

  /** B3–B5: chọn khuôn bữa có điểm phạt thấp nhất. */
  planMeal(meal, target, usage) {
    let best = null;
    for (const template of this.templatesFor(meal)) {
      if (template.some(([pool]) => !pool || pool.length === 0)) continue;
      const combo = [];
      for (const [pool, minF, maxF] of template) {
        let bestPick = null;
        for (const food of pool) {
          if (combo.some((c) => c.food.id === food.id)) continue;
          const trial = this.#fitPortions([...combo, { food, minF, maxF }], target);
          const s = this.score(trial, target, usage);
          if (!bestPick || s < bestPick.score) bestPick = { food, minF, maxF, score: s };
        }
        if (bestPick) combo.push({ food: bestPick.food, minF: bestPick.minF, maxF: bestPick.maxF });
      }
      if (!combo.length) continue;
      const fitted = this.#fitPortions(combo, target);
      const s = this.score(fitted, target, usage);
      if (!best || s < best.score) best = { combo: fitted, score: s };
    }
    return best ? best.combo : [];
  }

  /** B4: co giãn khẩu phần trong [min, max] × khẩu phần chuẩn để tổng kcal sát mục tiêu. */
  #fitPortions(combo, target) {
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
      if (usedToday.has(c.food.id)) s += c.food.kind === 'DISH' ? 1.5 : 0.3;
      const recent = history.slice(-2).some((h) => h.foodIds.has(c.food.id));
      if (recent && c.food.kind === 'DISH') s += 0.45;
      s += 0.08 * (counts.get(c.food.id) || 0);
    }
    return s + this.random() * 0.25;
  }
}
