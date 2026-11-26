import { MealPlan, MealPlanItem } from '../domain/MealPlan.js';
import { MEAL_TYPES } from '../domain/enums.js';
import { formatLunar, solarToLunar } from '../domain/LunarCalendar.js';
import { FamilyMealRepository, FamilyPlanRepository } from '../repositories/familyRepository.js';
import { FoodRepository } from '../repositories/foodRepository.js';
import { HouseholdRepository } from '../repositories/householdRepository.js';
import { UserRepository } from '../repositories/userRepository.js';
import { FamilyPlanner } from './familyPlanner.js';
import { MEAL_ORDER } from './mealPlanner.js';
import { MealPlanService } from './mealPlanService.js';
import { HouseholdService } from './householdService.js';
import { DiaryService } from './diaryService.js';
import { FamilyMealService, foodBrief } from './familyMealService.js';
import { addDays, badRequest, check, conflict, dateRange, forbidden, hashString, notFound, seededRandom, todayISO } from '../utils/common.js';

const portion = (food, grams) => ({ food: foodBrief(food), grams: Math.round(grams), kcal: Math.round(food.nutrientsFor(grams).kcal), priceVnd: food.priceFor(grams) });

/** Thực đơn chung của cả nhà (mâm cơm + bữa riêng của từng người). */
export const FamilyPlanService = {
  /** @param {{seed?: string}} opts  hạt giống cố định (dùng khi seed dữ liệu demo) */
  generate(owner, data, { seed = null } = {}) {
    const startDate = check.date(data.startDate || todayISO());
    const days = check.number(data.days ?? 7, 'Số ngày', { min: 1, max: 14 });
    const { household, items } = this.buildItems(owner, { startDate, days }, { seed });
    const id = FamilyPlanRepository.insert({
      householdId: household.id,
      title: check.string(data.title, 'Tên thực đơn', { min: 0, max: 100, optional: true }) || `Thực đơn gia đình ${days} ngày từ ${startDate.split('-').reverse().join('/')}`,
      startDate,
      endDate: addDays(startDate, days - 1),
      budgetVnd: household.dailyBudgetVnd,
      items,
    });
    return this.view(owner, FamilyPlanRepository.findById(id));
  },

  /** Chạy thuật toán mâm cho cả nhà (chưa lưu). */
  buildItems(owner, { startDate, days }, { seed = null } = {}) {
    const { household, members } = HouseholdService.members(owner);
    if (!household || members.length < 2) throw badRequest('Hãy thêm ít nhất một thành viên gia đình trước khi lập thực đơn chung');
    const salt = seed ?? `${Date.now()}`;
    const planMembers = members.map((m) => {
      if (!m.ctx.target) throw badRequest(`${m.user.fullName} chưa có đủ chỉ số cơ thể để lập thực đơn`);
      return { id: m.user.id, planner: MealPlanService.plannerFor(m.user.id, `fam:${m.user.id}:${startDate}:${salt}`).planner };
    });
    const planner = new FamilyPlanner({ members: planMembers, sharedMeals: household.sharedMeals, random: seededRandom(hashString(`fam:${household.id}:${startDate}:${salt}`)) });
    const items = planner.generate({ startDate, days, budgetVnd: household.dailyBudgetVnd });
    if (!items.length) throw badRequest('Không tìm được món phù hợp với cả nhà. Hãy nới lỏng danh sách kiêng của các thành viên.');
    return { household, items };
  },

  list(owner) {
    const household = HouseholdRepository.findByOwner(owner.id);
    return household ? FamilyPlanRepository.listByHousehold(household.id) : [];
  },

  get(owner, id) {
    return this.view(owner, this.own(owner, id));
  },

  remove(owner, id) {
    FamilyPlanRepository.delete(this.own(owner, id).id);
  },

  own(owner, id) {
    const plan = FamilyPlanRepository.findById(Number(id));
    if (!plan) throw notFound('Không tìm thấy thực đơn gia đình');
    const household = HouseholdRepository.findByOwner(owner.id);
    if (!household || household.id !== plan.householdId) throw forbidden();
    return plan;
  },

  /** Dạng hiển thị: theo ngày → bữa → (mâm chung: món + phần từng người | bữa riêng: món của từng người). */
  view(owner, plan) {
    const { household, members } = HouseholdService.members(owner);
    const inPlan = members.filter((m) => plan.items.some((i) => i.memberId === m.user.id));
    const info = inPlan.map((m) => ({ id: m.user.id, fullName: m.user.fullName, relation: m.relation, targetKcal: m.ctx.target?.calories ?? null }));
    const roles = FoodRepository.recipeRoles([...new Set(plan.items.map((i) => i.food.id))]);
    // vị trí món trên mâm: cơm/tinh bột ở giữa, món mặn, rau, canh quanh mâm
    const slotOf = (food) => (food.category === 'Ngũ cốc & tinh bột' ? 'STAPLE' : ['PROTEIN', 'VEG', 'SOUP'].includes(roles.get(food.id)) ? roles.get(food.id) : 'OTHER');
    const days = dateRange(plan.startDate, plan.endDate).map((date) => {
      const dayItems = plan.items.filter((i) => i.planDate === date);
      const meals = MEAL_ORDER.filter((mt) => dayItems.some((i) => i.mealType === mt)).map((mealType) => {
        const mi = dayItems.filter((i) => i.mealType === mealType);
        const shared = mi.some((i) => i.shared);
        const groups = new Map();
        for (const i of mi.filter((x) => x.shared)) {
          if (!groups.has(i.food.id)) groups.set(i.food.id, { food: i.food, list: [] });
          groups.get(i.food.id).list.push(i);
        }
        const dishes = [...groups.values()].map(({ food, list }) => ({
          food: foodBrief(food),
          slot: slotOf(food),
          totalGrams: list.reduce((s, i) => s + Math.round(i.grams), 0),
          priceVnd: list.reduce((s, i) => s + food.priceFor(i.grams), 0),
          shares: list.map((i) => ({ memberId: i.memberId, grams: Math.round(i.grams), kcal: Math.round(food.nutrientsFor(i.grams).kcal) })),
        }));
        const extras = shared ? mi.filter((i) => !i.shared).map((i) => ({ memberId: i.memberId, ...portion(i.food, i.grams) })) : [];
        const individual = shared
          ? []
          : info.map((m) => ({ memberId: m.id, items: mi.filter((i) => i.memberId === m.id).map((i) => portion(i.food, i.grams)) })).filter((x) => x.items.length);
        return { mealType, shared, dishes, extras, individual };
      });
      const totals = info.map((m) => {
        const kcal = Math.round(dayItems.filter((i) => i.memberId === m.id).reduce((s, i) => s + i.food.nutrientsFor(i.grams).kcal, 0));
        return { memberId: m.id, kcal, pct: m.targetKcal ? Math.round((kcal / m.targetKcal) * 100) : null };
      });
      const lunar = solarToLunar(date);
      return {
        date,
        lunar: { ...lunar, label: formatLunar(lunar) },
        vegetarianMemberIds: inPlan.filter((m) => m.ctx.goal.isVegetarianDay(date)).map((m) => m.user.id),
        meals,
        totals,
        priceVnd: dayItems.reduce((s, i) => s + i.food.priceFor(i.grams), 0),
      };
    });
    return {
      id: plan.id,
      title: plan.title,
      startDate: plan.startDate,
      endDate: plan.endDate,
      budgetVnd: plan.budgetVnd,
      createdAt: plan.createdAt,
      sharedMeals: household?.sharedMeals ?? [],
      members: info,
      days,
    };
  },

  /** Danh sách đi chợ chung: tách món nấu thành nguyên liệu, cộng dồn cho cả nhà. */
  grocery(owner, id, { from, to } = {}) {
    const plan = this.own(owner, id);
    const start = from ? check.date(from) : plan.startDate;
    const end = to ? check.date(to) : plan.endDate;
    const items = plan.items.filter((i) => i.planDate >= start && i.planDate <= end).map((i) => new MealPlanItem({ planDate: i.planDate, mealType: i.mealType, food: i.food, grams: i.grams }));
    const cache = new Map();
    const lookup = (foodId) => {
      if (!cache.has(foodId)) cache.set(foodId, FoodRepository.findById(foodId));
      return cache.get(foodId);
    };
    const list = new MealPlan({ items }).groceryList(lookup);
    return { planId: plan.id, from: start, to: end, totalPriceVnd: list.reduce((s, i) => s + i.priceVnd, 0), items: list };
  },

  /** Ghi một bữa của thực đơn vào nhật ký: bữa chung => một "mâm" chia sẵn phần; bữa riêng => từng người. */
  logMeal(owner, id, data) {
    const plan = this.own(owner, id);
    const date = check.date(data.date);
    const mealType = check.oneOf(data.mealType, 'Bữa ăn', MEAL_TYPES);
    const items = plan.items.filter((i) => i.planDate === date && i.mealType === mealType);
    if (!items.length) throw badRequest('Bữa này không có trong thực đơn');
    if (items.some((i) => i.shared)) {
      const household = HouseholdRepository.findByOwner(owner.id);
      if (FamilyMealRepository.listByDate(household.id, date).some((m) => m.mealType === mealType && m.familyPlanId === plan.id)) {
        throw conflict('Mâm này đã được ghi vào nhật ký. Hoàn tác trước nếu muốn ghi lại.');
      }
      const dishes = [...new Map(items.map((i) => [i.food.id, { food: i.food }])).values()];
      const shares = items.map((i) => ({ memberId: i.memberId, foodId: i.food.id, grams: Math.round(i.grams) }));
      return FamilyMealService.save(owner, { household, date, mealType, dishes }, shares, plan.id);
    }
    const byMember = new Map();
    for (const i of items) byMember.set(i.memberId, [...(byMember.get(i.memberId) || []), { foodId: i.food.id, grams: Math.round(i.grams), mealType }]);
    let logged = 0;
    for (const [memberId, list] of byMember) {
      logged += DiaryService.addMany(UserRepository.findById(memberId), { date, mealType, items: list, source: 'MEAL_PLAN' }).length;
    }
    return { date, mealType, logged };
  },
};
