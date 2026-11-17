import { MEAL_ORDER, MealPlanner } from './mealPlanner.js';
import { addDays, clamp, normalizeText } from '../utils/common.js';

/**
 * THUẬT TOÁN MÂM CƠM GIA ĐÌNH
 * ------------------------------------------------------------
 * Bài toán: một gia đình nhiều thế hệ ăn CHUNG một mâm, nhưng mỗi người có nhu cầu năng lượng và bệnh lý
 * khác nhau (ông gút + tiểu đường, mẹ giảm cân, con đang lớn). Ứng dụng đếm calo thông thường giả định
 * mỗi người một đĩa riêng.
 *
 * Mỗi thành viên có một MealPlanner riêng (hạn mức, luật lọc món, ngày chay). FamilyPlanner điều phối:
 *  M1. Mỗi ngày, mỗi người giữ phần năng lượng/macro/ngân sách còn lại (như B6 của MealPlanner).
 *  M2. Bữa KHÔNG chung (sáng, phụ...): mỗi người tự lập bữa bằng MealPlanner của mình.
 *  M3. Bữa CHUNG (trưa/tối): chọn mâm theo khuôn [món mặn, cơm, rau, canh], tham lam từng ô.
 *      Ứng viên = món nằm trong nhóm được phép của ÍT NHẤT một người.
 *      Chi phí ứng viên = Σ_i điểm phạt của người i với khẩu phần của riêng họ (chỉ các món người i ăn được)
 *                        + 0.6 × số người KHÔNG ăn được món đó.
 *      Ô tinh bột ưu tiên CƠM (+0.3 nếu là khoai...): mâm cơm Việt lấy nồi cơm làm trung tâm.
 *  M4. Ai không ăn được món mặn hoặc cơm của mâm (ngày chay, gút, tiểu đường...) => thêm "PHẦN RIÊNG":
 *      món tốt nhất cùng loại trong nhóm món của chính người đó (vd: đậu hũ cho ông ngày rằm, cơm gạo lứt).
 *  M5. Chia khẩu phần – CƠM LÀ CẦN GẠT CHÍNH: món mặn/rau/canh co giãn (0.4–1.8 / 0.5–1.5 phần) để lấy phần
 *      năng lượng còn lại sau khi chừa cho cơm (≈ 75% tỷ lệ tinh bột trong hạn mức của người đó), rồi cơm bù
 *      cho đủ mục tiêu bữa (0.3–2.5 chén, làm tròn ¼ chén).
 *      => cùng một nồi cơm, đĩa thịt kho, nhưng ông 1 chén, bố 2 chén, bé nửa chén.
 */
const EXCLUDED_PENALTY = 0.6;
const NON_RICE_STAPLE_PENALTY = 0.6;
const PRIVATE_SLOTS = ['PROTEIN', 'STAPLE'];
const isRice = (food) => normalizeText(food.name).startsWith('com ');
const TRAY_SLOTS = [
  // [tên ô, lấy nhóm ứng viên từ pools, hệ số min, max]
  ['PROTEIN', (P, meal) => P[meal].PROTEIN, 0.4, 1.8],
  ['STAPLE', (P) => P.staples, 0.3, 2.5],
  ['VEG', (P, meal) => P[meal].VEG, 0.5, 1.5],
  ['SOUP', (P, meal) => P[meal].SOUP, 0.5, 1.5],
];
const TRAY_MEALS = ['LUNCH', 'DINNER'];

/**
 * M5: khẩu phần một người trong mâm. Trả về cùng thứ tự với `dishes`.
 * @param {Array<{slot:string, food, minF:number, maxF:number}>} dishes
 */
export function fitPlate(planner, dishes, target) {
  const staple = dishes.find((d) => d.slot === 'STAPLE');
  if (!staple || target.kcal <= 0) return planner.fitPortions(dishes, target);
  const riceShare = clamp(((target.carbs * 4) / target.kcal) * 0.75, 0.2, 0.5);
  const others = dishes.filter((d) => d !== staple);
  const fittedOthers = others.length ? planner.fitPortions(others, { ...target, kcal: target.kcal * (1 - riceShare) }) : [];
  const used = fittedOthers.reduce((s, f) => s + f.food.nutrientsFor(f.grams).kcal, 0);
  const perGram = staple.food.nutrientsFor(100).kcal / 100;
  const quarter = staple.food.servingG / 4;
  const raw = perGram > 0 ? (target.kcal - used) / perGram : staple.food.servingG;
  const grams = Math.round(clamp(raw, staple.minF * staple.food.servingG, staple.maxF * staple.food.servingG) / quarter) * quarter;
  const fittedStaple = { food: staple.food, grams: Math.max(quarter, grams), minF: staple.minF, maxF: staple.maxF };
  let k = 0;
  return dishes.map((d) => (d === staple ? fittedStaple : fittedOthers[k++]));
}

export class FamilyPlanner {
  /**
   * @param {object} p
   * @param {Array<{id:number, planner:MealPlanner}>} p.members
   * @param {string[]} p.sharedMeals  bữa ăn chung của cả nhà, vd ['DINNER']
   * @param {() => number} p.random
   */
  constructor({ members, sharedMeals = ['DINNER'], random }) {
    if (!members.length) throw new Error('Gia đình cần ít nhất một thành viên');
    this.members = members;
    this.sharedMeals = sharedMeals;
    this.random = random;
  }

  /** @returns {Array<{planDate:string, mealType:string, memberId:number, food, grams:number, shared:boolean}>} */
  generate({ startDate, days, budgetVnd }) {
    const totalKcal = this.members.reduce((s, m) => s + m.planner.target.calories, 0);
    const state = new Map(
      this.members.map((m) => [m.id, { usage: { usedToday: new Set(), history: [], counts: new Map() }, budget: (budgetVnd * m.planner.target.calories) / totalKcal }]),
    );
    const items = [];

    for (let d = 0; d < days; d++) {
      const date = addDays(startDate, d);
      for (const m of this.members) {
        const s = state.get(m.id);
        s.usage.usedToday = new Set();
        s.remaining = m.planner.dayBudget(s.budget);
        s.shareLeft = m.planner.meals().reduce((sum, meal) => sum + m.planner.goal.mealDistribution()[meal], 0);
      }

      for (const meal of MEAL_ORDER) {
        const eaters = this.members.filter((m) => m.planner.meals().includes(meal));
        if (!eaters.length) continue;
        const targets = new Map(eaters.map((m) => [m.id, m.planner.mealTarget(meal, state.get(m.id).remaining, state.get(m.id).shareLeft)]));

        let plates; // Map memberId -> [{food, grams, shared}]
        if (this.sharedMeals.includes(meal) && TRAY_MEALS.includes(meal) && eaters.length >= 2) {
          plates = this.planTray(meal, date, eaters, targets, state);
        } else {
          plates = new Map(eaters.map((m) => [m.id, m.planner.planMeal(meal, targets.get(m.id), state.get(m.id).usage, date).map((c) => ({ ...c, shared: false }))]));
        }

        for (const m of eaters) {
          const s = state.get(m.id);
          const plate = plates.get(m.id) || [];
          for (const p of plate) {
            items.push({ planDate: date, mealType: meal, memberId: m.id, food: p.food, grams: p.grams, shared: p.shared });
            m.planner.recordUse(s.usage, p.food);
          }
          s.remaining = MealPlanner.consume(s.remaining, plate);
          s.shareLeft -= m.planner.goal.mealDistribution()[meal];
        }
      }
      for (const m of this.members) {
        const s = state.get(m.id);
        s.usage.history.push({ date, foodIds: s.usage.usedToday });
      }
    }
    return items;
  }

  /** M3–M5: chọn mâm chung + phần riêng + khẩu phần từng người. */
  planTray(meal, date, eaters, targets, state) {
    const poolsOf = new Map(eaters.map((m) => [m.id, m.planner.poolsFor(date)]));
    // canEat[memberId][slot] = Set(foodId) – món nằm trong nhóm được phép của người đó
    const canEat = new Map(
      eaters.map((m) => [m.id, Object.fromEntries(TRAY_SLOTS.map(([slot, pick]) => [slot, new Set((pick(poolsOf.get(m.id), meal) || []).map((f) => f.id))]))]),
    );

    const tray = []; // [{slot, food, minF, maxF}]
    for (const [slot, pick, minF, maxF] of TRAY_SLOTS) {
      const candidates = new Map();
      for (const m of eaters) for (const f of pick(poolsOf.get(m.id), meal) || []) candidates.set(f.id, f);
      let best = null;
      for (const food of candidates.values()) {
        const trial = [...tray, { slot, food, minF, maxF }];
        let cost = 0;
        let excluded = 0;
        for (const m of eaters) {
          if (!canEat.get(m.id)[slot].has(food.id)) excluded++;
          cost += this.#memberCost(m, trial, canEat, targets, state);
        }
        cost += EXCLUDED_PENALTY * excluded;
        if (slot === 'STAPLE' && !isRice(food)) cost += NON_RICE_STAPLE_PENALTY;
        if (!best || cost < best.cost) best = { food, cost };
      }
      if (best) tray.push({ slot, food: best.food, minF, maxF });
    }

    const plates = new Map();
    for (const m of eaters) {
      const mine = tray.filter((t) => canEat.get(m.id)[t.slot].has(t.food.id));
      const extras = [];
      // M4: không ăn được món mặn / cơm của mâm => phần riêng cùng loại
      for (const slot of PRIVATE_SLOTS) {
        const onTray = tray.find((t) => t.slot === slot);
        if (!onTray || mine.includes(onTray)) continue;
        const [, pick, minF, maxF] = TRAY_SLOTS.find(([name]) => name === slot);
        let best = null;
        for (const food of pick(poolsOf.get(m.id), meal) || []) {
          const trial = [...mine, ...extras, { slot, food, minF, maxF }];
          const cost = m.planner.score(fitPlate(m.planner, trial, targets.get(m.id)), targets.get(m.id), state.get(m.id).usage) + (slot === 'STAPLE' && !isRice(food) ? NON_RICE_STAPLE_PENALTY : 0);
          if (!best || cost < best.cost) best = { food, cost };
        }
        if (best) extras.push({ slot, food: best.food, minF, maxF, extra: true });
      }
      const all = [...mine, ...extras];
      const fitted = all.length ? fitPlate(m.planner, all, targets.get(m.id)) : [];
      plates.set(
        m.id,
        fitted.map((f, i) => ({ food: f.food, grams: Math.round(f.grams), shared: !all[i].extra })),
      );
    }
    return plates;
  }

  /** Điểm phạt của một người với mâm thử: chỉ tính các món người đó ăn được, khẩu phần co giãn theo mục tiêu riêng. */
  #memberCost(m, trial, canEat, targets, state) {
    const mine = trial.filter((t) => canEat.get(m.id)[t.slot].has(t.food.id));
    const target = targets.get(m.id);
    return m.planner.score(mine.length ? fitPlate(m.planner, mine, target) : [], target, state.get(m.id).usage);
  }
}
