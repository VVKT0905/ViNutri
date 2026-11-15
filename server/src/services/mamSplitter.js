import { badRequest } from '../utils/common.js';

/**
 * CHIA MÂM THEO NHU CẦU (khi ghi bữa ăn chung thực tế)
 * ------------------------------------------------------------
 * Đầu vào: các món trên mâm + tổng lượng mỗi món, những người cùng ăn, khẩu vị hôm đó
 * (ăn ít 0.75 / vừa 1 / nhiều 1.25) và phần người dùng tự chỉnh (gram cố định).
 *  C1. Trọng số người i = hạn mức kcal/ngày × tỷ lệ bữa của người đó × khẩu vị.
 *  C2. Với từng món: người "được ăn" = món không phạm bệnh lý, chế độ ăn, danh sách kiêng, ngày chay.
 *      Không ai được ăn => chia cho mọi người và ghi chú lại.
 *  C3. Phần chỉnh tay giữ nguyên; phần còn lại chia theo trọng số cho những người được ăn còn lại.
 *  C4. Làm tròn 5 g; phần dư do làm tròn dồn vào người nhận nhiều nhất => tổng luôn đúng bằng tổng món.
 */
const ROUND = 5;

/** Lý do một người không nên ăn món này trong ngày `date` (null = ăn được). */
export function exclusionReason(goal, food, date) {
  const conflicts = food.conflictsWith(goal.conditions);
  if (conflicts.length) return conflicts[0];
  const diet = goal.dietType === 'INTERMITTENT_FASTING' ? 'NORMAL' : goal.dietType;
  if (!food.fitsDiet(diet)) return 'Không hợp chế độ ăn';
  if (goal.excludes(food)) return 'Nằm trong danh sách không ăn';
  if (goal.isVegetarianDay(date) && !food.isChay()) return 'Hôm nay là ngày ăn chay theo lịch âm';
  return null;
}

/**
 * @param {object} p
 * @param {Array<{id:number, name:string, goal, target, appetite?:number}>} p.eaters
 * @param {Array<{food, totalGrams:number}>} p.dishes
 * @param {string} p.date
 * @param {string} p.mealType
 * @param {Array<{memberId:number, foodId:number, grams:number}>} [p.pins]
 */
export function splitTray({ eaters, dishes, date, mealType, pins = [] }) {
  const weight = new Map(
    eaters.map((e) => {
      const share = e.goal.mealDistribution()[mealType] || 0.3;
      return [e.id, e.target.calories * share * (e.appetite ?? 1)];
    }),
  );
  const shares = [];
  const notes = [];

  for (const { food, totalGrams } of dishes) {
    const pinned = pins.filter((p) => p.foodId === food.id);
    const pinnedTotal = pinned.reduce((s, p) => s + p.grams, 0);
    if (pinnedTotal > totalGrams) throw badRequest(`Phần chỉnh tay của "${food.name}" (${pinnedTotal} g) lớn hơn tổng món (${totalGrams} g)`);
    for (const p of pinned) shares.push({ memberId: p.memberId, foodId: food.id, grams: p.grams });

    const free = eaters.filter((e) => !pinned.some((p) => p.memberId === e.id));
    const reasons = new Map(free.map((e) => [e.id, exclusionReason(e.goal, food, date)]));
    let eligible = free.filter((e) => !reasons.get(e.id));
    for (const e of free.filter((x) => reasons.get(x.id))) {
      if (eligible.length) notes.push(`${e.name} không ăn ${food.name} (${reasons.get(e.id)}) – phần đó chia cho người khác.`);
    }
    if (!eligible.length && free.length) {
      eligible = free;
      notes.push(`Không ai trong mâm hợp với ${food.name}; đã chia theo nhu cầu – nên cân nhắc thay món.`);
    }
    const rest = totalGrams - pinnedTotal;
    if (rest <= 0) continue;
    if (!eligible.length) {
      notes.push(`Còn dư ${rest} g ${food.name} chưa chia cho ai.`);
      continue;
    }
    const wSum = eligible.reduce((s, e) => s + weight.get(e.id), 0);
    const part = eligible.map((e) => ({ memberId: e.id, foodId: food.id, grams: Math.round((rest * weight.get(e.id)) / wSum / ROUND) * ROUND }));
    const diff = rest - part.reduce((s, p) => s + p.grams, 0);
    part.sort((a, b) => b.grams - a.grams)[0].grams += diff;
    shares.push(...part);
  }

  const perMember = eaters.map((e) => {
    const kcal = Math.round(
      shares
        .filter((s) => s.memberId === e.id)
        .reduce((sum, s) => sum + dishes.find((d) => d.food.id === s.foodId).food.nutrientsFor(s.grams).kcal, 0),
    );
    const mealTargetKcal = Math.round(e.target.calories * (e.goal.mealDistribution()[mealType] || 0.3));
    return { memberId: e.id, kcal, mealTargetKcal, pct: mealTargetKcal ? Math.round((kcal / mealTargetKcal) * 100) : 0 };
  });
  return { shares: shares.filter((s) => s.grams > 0), perMember, notes };
}
