import { DiaryEntry } from '../domain/Tracking.js';
import { MEAL_TYPES } from '../domain/enums.js';
import { transaction } from '../db/database.js';
import { FamilyMealRepository } from '../repositories/familyRepository.js';
import { FoodRepository } from '../repositories/foodRepository.js';
import { DiaryRepository } from '../repositories/trackingRepository.js';
import { HouseholdRepository } from '../repositories/householdRepository.js';
import { DiaryService } from './diaryService.js';
import { FoodService } from './foodService.js';
import { HouseholdService } from './householdService.js';
import { splitTray } from './mamSplitter.js';
import { badRequest, check, notFound, todayISO } from '../utils/common.js';

const APPETITES = [0.75, 1, 1.25];
const MAX_DISHES = 15;

export const foodBrief = (f) => ({ id: f.id, name: f.name, kind: f.kind, category: f.category, unit: f.unit, servingG: f.servingG, servingLabel: f.servingLabel, isChay: f.isChay(), purine: f.purine });

/** Ghi "cả mâm" một lần – app chia phần cho từng người và ghi vào nhật ký của họ. */
export const FamilyMealService = {
  /** Kiểm tra dữ liệu mâm và nạp ngữ cảnh dinh dưỡng của những người cùng ăn. */
  parse(owner, data) {
    const date = check.date(data.date || todayISO());
    const mealType = check.oneOf(data.mealType, 'Bữa ăn', MEAL_TYPES);
    const raw = Array.isArray(data.dishes) ? data.dishes : [];
    if (!raw.length) throw badRequest('Mâm cần ít nhất một món');
    if (raw.length > MAX_DISHES) throw badRequest(`Mâm tối đa ${MAX_DISHES} món`);
    const byFood = new Map();
    for (const d of raw) {
      const food = FoodService.get(owner, d.foodId);
      const grams = check.number(d.totalGrams, `Tổng lượng ${food.name}`, { min: 5, max: 20000 });
      byFood.set(food.id, { food, totalGrams: (byFood.get(food.id)?.totalGrams ?? 0) + grams });
    }
    const dishes = [...byFood.values()];

    const { household, members } = HouseholdService.members(owner);
    if (!household) throw badRequest('Hãy thêm thành viên gia đình trước khi ghi cả mâm');
    const ids = (Array.isArray(data.memberIds) && data.memberIds.length ? data.memberIds : members.map((m) => m.user.id)).map(Number);
    const appetite = data.appetite || {};
    const eaters = [...new Set(ids)].map((id) => {
      const m = members.find((x) => x.user.id === id);
      if (!m) throw notFound(`Không tìm thấy thành viên #${id} trong gia đình của bạn`);
      if (!m.ctx.target) throw badRequest(`${m.user.fullName} chưa có đủ chỉ số cơ thể để tính khẩu phần`);
      const a = Number(appetite[id] ?? 1);
      return { id, name: m.user.fullName, goal: m.ctx.goal, target: m.ctx.target, appetite: APPETITES.includes(a) ? a : 1 };
    });
    const pins = (Array.isArray(data.pins) ? data.pins : []).map((p) => {
      const pin = { memberId: Number(p.memberId), foodId: Number(p.foodId), grams: check.number(p.grams, 'Phần chỉnh tay', { min: 0, max: 20000 }) };
      if (!eaters.some((e) => e.id === pin.memberId) || !byFood.has(pin.foodId)) throw badRequest('Phần chỉnh tay không khớp người ăn hoặc món trên mâm');
      return pin;
    });
    return { household, date, mealType, dishes, eaters, pins };
  },

  preview(owner, data) {
    return splitTray(this.parse(owner, data));
  },

  create(owner, data) {
    const p = this.parse(owner, data);
    const split = splitTray(p);
    const meal = this.save(owner, p, split.shares);
    return { ...meal, notes: split.notes };
  },

  /** Lưu mâm + ghi từng phần vào nhật ký (nguồn FAMILY_MEAL), rồi đánh giá cảnh báo của từng người. */
  save(owner, { household, date, mealType, dishes }, shares, familyPlanId = null) {
    const foodById = new Map(dishes.map((d) => [d.food.id, d.food]));
    const id = transaction(() => {
      const mealId = FamilyMealRepository.insert({ householdId: household.id, mealDate: date, mealType, familyPlanId, createdBy: owner.id });
      for (const s of shares) {
        if (!(s.grams > 0)) continue;
        const food = foodById.get(s.foodId);
        DiaryRepository.insert(
          new DiaryEntry({ userId: s.memberId, logDate: date, mealType, food, quantity: s.grams, unit: food.unit === 'ml' ? 'ML' : 'G', grams: s.grams, source: 'FAMILY_MEAL', familyMealId: mealId }),
        );
      }
      return mealId;
    });
    for (const uid of new Set(shares.map((s) => s.memberId))) DiaryService._afterChange(uid, date);
    return this.view(FamilyMealRepository.findById(id));
  },

  view(meal) {
    const shares = FamilyMealRepository.shares(meal.id);
    const foods = new Map();
    for (const s of shares) if (!foods.has(s.foodId)) foods.set(s.foodId, FoodRepository.findById(s.foodId));
    const dishes = [...foods.values()].map((food) => {
      const mine = shares.filter((s) => s.foodId === food.id);
      return {
        food: foodBrief(food),
        totalGrams: Math.round(mine.reduce((sum, s) => sum + s.grams, 0)),
        shares: mine.map((s) => ({ memberId: s.memberId, grams: Math.round(s.grams), kcal: Math.round(food.nutrientsFor(s.grams).kcal) })),
      };
    });
    const memberIds = [...new Set(shares.map((s) => s.memberId))];
    const perMember = memberIds.map((memberId) => ({ memberId, kcal: dishes.reduce((sum, d) => sum + (d.shares.find((s) => s.memberId === memberId)?.kcal ?? 0), 0) }));
    return { id: meal.id, date: meal.mealDate, mealType: meal.mealType, familyPlanId: meal.familyPlanId, createdAt: meal.createdAt, dishes, perMember };
  },

  list(owner, date) {
    const household = HouseholdRepository.findByOwner(owner.id);
    if (!household) return [];
    return FamilyMealRepository.listByDate(household.id, check.date(date || todayISO())).map((m) => this.view(m));
  },

  remove(owner, id) {
    const household = HouseholdRepository.findByOwner(owner.id);
    const meal = FamilyMealRepository.findById(Number(id));
    if (!meal || !household || meal.householdId !== household.id) throw notFound('Không tìm thấy mâm cơm');
    const memberIds = [...new Set(FamilyMealRepository.shares(meal.id).map((s) => s.memberId))];
    FamilyMealRepository.delete(meal.id); // các phần trong nhật ký xóa theo (ON DELETE CASCADE)
    for (const uid of memberIds) DiaryService._afterChange(uid, meal.mealDate);
  },
};
