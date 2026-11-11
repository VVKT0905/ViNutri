import { FoodRepository } from '../repositories/foodRepository.js';
import { DiaryService } from './diaryService.js';
import { ProfileService } from './profileService.js';
import { normalizeText, nowTimeHM, round, todayISO } from '../utils/common.js';

/**
 * ĐỀ XUẤT BÙ ĐẮP DINH DƯỠNG cho bữa tiếp theo.
 * Xác định bữa kế tiếp -> năng lượng dành cho bữa đó -> chấm điểm từng món theo mức độ
 * "lấp đầy" phần đạm/xơ/tinh bột còn thiếu mà không vượt đường, natri, béo bão hòa còn lại.
 */
export const SuggestionService = {
  nextMeal(date, entries, goal) {
    const logged = new Set(entries.map((e) => e.mealType));
    const time = date === todayISO() ? nowTimeHM() : '23:59';
    const order = goal.dietType === 'INTERMITTENT_FASTING' ? ['LUNCH', 'SNACK', 'DINNER'] : ['BREAKFAST', 'LUNCH', 'SNACK', 'DINNER'];
    const byTime = time < '10:00' ? 'BREAKFAST' : time < '14:00' ? 'LUNCH' : time < '17:00' ? 'SNACK' : 'DINNER';
    const candidates = order.filter((m) => !logged.has(m));
    if (candidates.includes(byTime)) return byTime;
    return candidates.find((m) => order.indexOf(m) > order.indexOf(byTime)) || (logged.has('SNACK') ? 'DINNER' : 'SNACK');
  },

  suggest(user, date = todayISO()) {
    const day = DiaryService.getDay(user.id, date);
    const { goal } = ProfileService.getContext(user.id);
    if (!day.target) return { meal: null, items: [], reason: 'Cần nhập chỉ số cơ thể để tính hạn mức' };
    const remaining = day.remaining();
    const meal = this.nextMeal(day.date, day.entries, goal);
    const dist = goal.mealDistribution();
    const totalLeftShare = ['BREAKFAST', 'LUNCH', 'SNACK', 'DINNER'].filter((m) => !day.entries.some((e) => e.mealType === m)).reduce((s, m) => s + dist[m], 0) || dist[meal] || 0.3;
    const mealKcal = Math.max(0, remaining.kcal * ((dist[meal] || 0.3) / totalLeftShare));

    const status = [];
    if (remaining.protein > 15) status.push(`thiếu ${remaining.protein} g đạm`);
    if (remaining.fiber > 8) status.push(`thiếu ${remaining.fiber} g chất xơ`);
    if (remaining.kcal < 0) status.push(`đã vượt ${-remaining.kcal} kcal`);
    if (remaining.sodium < 300) status.push('natri gần chạm ngưỡng');
    if (remaining.sugar < 5) status.push('đường gần chạm ngưỡng');

    if (mealKcal < 60) {
      return {
        meal,
        mealKcal: 0,
        status,
        items: [],
        reason: remaining.kcal < 0 ? 'Bạn đã dùng hết năng lượng hôm nay. Nên ưu tiên rau luộc, canh rau, trà không đường và vận động nhẹ.' : 'Năng lượng còn lại rất ít, chỉ nên ăn nhẹ (rau, trái cây ít ngọt).',
      };
    }

    const recipes = FoodRepository.plannableRecipes(user.id).filter((r) => r.mealTypes.includes(meal) || (meal === 'SNACK' && r.role === 'SNACK'));
    // Chỉ thực phẩm ăn liền: trái cây, sữa/sữa chua, các loại hạt (không gợi ý nguyên liệu sống như đậu khô)
    const readyWords = ['sua chua', 'sua tuoi', 'sua dau nanh', 'hat dieu', 'hanh nhan', 'dau phong', 'trung ga luoc'];
    const fruitsDairy = FoodRepository.listByCategory(['Trái cây', 'Trứng & sữa', 'Đậu & hạt']).filter(
      (f) => (f.category === 'Trái cây' && f.code !== 'sau_rieng') || readyWords.some((w) => normalizeText(f.name).includes(w)),
    );
    const chayDay = goal.isVegetarianDay(day.date);
    const pool = [...recipes, ...(meal === 'SNACK' || mealKcal < 350 ? fruitsDairy : [])].filter(
      (f) =>
        f.fitsDiet(goal.dietType === 'INTERMITTENT_FASTING' ? 'NORMAL' : goal.dietType) &&
        !f.conflictsWith(goal.conditions).length &&
        !goal.excludes(f) &&
        (!chayDay || f.isChay()),
    );
    const eatenIds = new Set(day.entries.map((e) => e.food.id));

    const scored = pool.map((food) => {
      const perServing = food.nutrientsFor(food.servingG);
      const factor = perServing.kcal > 0 ? Math.min(2, Math.max(0.5, mealKcal / perServing.kcal)) : 1;
      const grams = food.kind === 'DISH' ? Math.max(0.5, Math.round(factor * 2) / 2) * food.servingG : Math.round((food.servingG * factor) / 10) * 10;
      const n = food.nutrientsFor(grams);
      let score = Math.abs(n.kcal - mealKcal) / Math.max(mealKcal, 1); // khớp năng lượng
      const gain = [];
      if (remaining.protein > 0) {
        const fill = Math.min(n.protein, remaining.protein) / remaining.protein;
        score -= fill * 0.8;
        if (n.protein >= 15) gain.push(`+${round(n.protein, 0)} g đạm`);
      }
      if (remaining.fiber > 0) {
        const fill = Math.min(n.fiber, remaining.fiber) / remaining.fiber;
        score -= fill * 0.6;
        if (n.fiber >= 3) gain.push(`+${round(n.fiber, 0)} g xơ`);
      }
      if (remaining.carbs < 0 && n.carbs > 20) score += 0.6;
      if (n.sodium > Math.max(remaining.sodium, 0)) score += 0.8;
      if (n.sugar > Math.max(remaining.sugar, 0)) score += 0.6;
      if (n.satFat > Math.max(remaining.satFat, 0)) score += 0.5;
      if (eatenIds.has(food.id)) score += 0.7;
      if (n.sodium < 400) gain.push('ít natri');
      return { food, grams, nutrients: n, score, reasons: gain.slice(0, 3) };
    });
    scored.sort((a, b) => a.score - b.score);
    return {
      meal,
      mealKcal: Math.round(mealKcal),
      status,
      reason: (status.length ? `Hôm nay bạn đang ${status.join(', ')}.` : 'Các chỉ số đang cân đối, tiếp tục duy trì nhé!') + (chayDay ? ' Hôm nay là ngày chay theo lịch âm của bạn – chỉ gợi ý món chay.' : ''),
      items: scored.slice(0, 6).map(({ score, ...rest }) => ({ ...rest, grams: Math.round(rest.grams) })),
    };
  },
};
