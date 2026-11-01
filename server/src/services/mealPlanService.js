import { MealPlan, MealPlanItem } from '../domain/MealPlan.js';
import { MEAL_TYPES } from '../domain/enums.js';
import { MealPlanRepository } from '../repositories/mealPlanRepository.js';
import { FoodRepository } from '../repositories/foodRepository.js';
import { ConnectionRepository } from '../repositories/consultationRepository.js';
import { MealPlanner } from './mealPlanner.js';
import { ProfileService } from './profileService.js';
import { AdviceService } from './adviceService.js';
import { DiaryService } from './diaryService.js';
import { FoodService } from './foodService.js';
import { addDays, badRequest, check, forbidden, hashString, notFound, seededRandom, todayISO } from '../utils/common.js';

const BASIC_CATEGORIES = ['Ngũ cốc & tinh bột', 'Trái cây', 'Trứng & sữa', 'Đậu & hạt'];

export const MealPlanService = {
  /** Tạo bộ lập thực đơn cho một người dùng (dùng chung cho tự động & chuyên gia). */
  plannerFor(userId, seedText) {
    const ctx = ProfileService.getContext(userId);
    if (!ctx.target) throw badRequest('Người dùng cần nhập chỉ số cơ thể để tính hạn mức trước khi lập thực đơn');
    const planner = new MealPlanner({
      recipes: FoodRepository.plannableRecipes(userId),
      basics: FoodRepository.listByCategory(BASIC_CATEGORIES),
      goal: ctx.goal,
      target: ctx.target,
      random: seededRandom(hashString(seedText)),
    });
    return { planner, ctx };
  },

  /** Sinh thực đơn tự động (thuật toán) + lời khuyên AI tùy chọn. */
  async generate(user, data) {
    const startDate = check.date(data.startDate || todayISO());
    const days = check.number(data.days ?? 7, 'Số ngày', { min: 1, max: 14 });
    const { planner, ctx } = this.plannerFor(user.id, `${user.id}:${startDate}:${Date.now()}`);
    const budget = check.number(data.dailyBudgetVnd ?? ctx.goal.dailyBudgetVnd, 'Ngân sách', { min: 20000, max: 5000000 });
    const items = planner.generate({ startDate, days, budgetVnd: budget });
    if (!items.length) throw badRequest('Không tìm được món phù hợp với chế độ ăn/bệnh lý hiện tại. Hãy nới lỏng danh sách kiêng.');
    const plan = new MealPlan({
      userId: user.id,
      createdBy: user.id,
      source: 'AUTO',
      title: check.string(data.title, 'Tên thực đơn', { min: 0, max: 100, optional: true }) || `Thực đơn ${days} ngày từ ${startDate.split('-').reverse().join('/')}`,
      startDate,
      endDate: addDays(startDate, days - 1),
      targetKcal: ctx.target.calories,
      items,
    });
    const useAi = data.withAdvice ?? ctx.settings.aiAdviceEnabled;
    if (useAi) {
      const advice = await AdviceService.adviseOnPlan(plan, ctx);
      plan.aiAdvice = advice.text;
    }
    return MealPlanRepository.insert(plan);
  },

  list(user) {
    return MealPlanRepository.listByUser(user.id).map((p) => ({ ...p.toJSON(), days: undefined, itemCount: p.items.length }));
  },

  /** Người dùng, người tạo, hoặc chuyên gia đang kết nối mới xem được. */
  get(user, id) {
    const plan = MealPlanRepository.findById(Number(id));
    if (!plan) throw notFound('Không tìm thấy thực đơn');
    const allowed = plan.userId === user.id || plan.createdBy === user.id || (user.role === 'EXPERT' && ConnectionRepository.isActiveBetween(plan.userId, user.id));
    if (!allowed) throw forbidden();
    return plan;
  },

  remove(user, id) {
    const plan = this.get(user, id);
    if (plan.userId !== user.id && plan.createdBy !== user.id) throw forbidden();
    MealPlanRepository.delete(plan.id);
  },

  async refreshAdvice(user, id) {
    const plan = this.get(user, id);
    const advice = await AdviceService.adviseOnPlan(plan, ProfileService.getContext(plan.userId));
    MealPlanRepository.setAdvice(plan.id, advice.text);
    return { ...advice, planId: plan.id };
  },

  /** Ghi toàn bộ món của 1 ngày trong thực đơn vào nhật ký. */
  applyToDiary(user, id, date) {
    const plan = this.get(user, id);
    if (plan.userId !== user.id) throw forbidden();
    const day = check.date(date);
    const items = plan.itemsOn(day);
    if (!items.length) throw badRequest('Ngày này không có trong thực đơn');
    return DiaryService.addMany(user, { date: day, source: 'MEAL_PLAN', items: items.map((i) => ({ foodId: i.food.id, grams: i.grams, mealType: i.mealType })) });
  },

  /** Danh sách đi chợ (tách công thức thành nguyên liệu), lọc theo khoảng ngày. */
  grocery(user, id, { from, to } = {}) {
    const plan = this.get(user, id);
    const start = from ? check.date(from) : plan.startDate;
    const end = to ? check.date(to) : plan.endDate;
    const sub = new MealPlan({ ...plan, items: plan.items.filter((i) => i.planDate >= start && i.planDate <= end) });
    const cache = new Map();
    const lookup = (foodId) => {
      if (!cache.has(foodId)) cache.set(foodId, FoodRepository.findById(foodId));
      return cache.get(foodId);
    };
    const checked = MealPlanRepository.groceryChecks(plan.id);
    const items = sub.groceryList(lookup).map((g) => ({ ...g, checked: checked.has(g.foodId) }));
    return { planId: plan.id, from: start, to: end, totalPriceVnd: items.reduce((s, i) => s + i.priceVnd, 0), items };
  },

  setGroceryCheck(user, id, foodId, checked) {
    const plan = this.get(user, id);
    MealPlanRepository.setGroceryCheck(plan.id, Number(foodId), !!checked);
  },

  // ----- Chuyên gia kê thực đơn trị liệu -----
  draftForClient(expert, clientId, data) {
    this.assertExpertOf(expert, clientId);
    const startDate = check.date(data.startDate || todayISO());
    const days = check.number(data.days ?? 7, 'Số ngày', { min: 1, max: 14 });
    const { planner, ctx } = this.plannerFor(clientId, `${clientId}:${startDate}:${Date.now()}`);
    const items = planner.generate({ startDate, days, budgetVnd: ctx.goal.dailyBudgetVnd });
    return { startDate, endDate: addDays(startDate, days - 1), targetKcal: ctx.target.calories, items };
  },

  prescribe(expert, clientId, data) {
    this.assertExpertOf(expert, clientId);
    const startDate = check.date(data.startDate);
    const endDate = check.date(data.endDate);
    if (endDate < startDate) throw badRequest('Ngày kết thúc phải sau ngày bắt đầu');
    const rawItems = Array.isArray(data.items) ? data.items : [];
    if (!rawItems.length) throw badRequest('Thực đơn cần ít nhất 1 món');
    const items = rawItems.slice(0, 400).map((it) => {
      const date = check.date(it.planDate, 'Ngày của món');
      if (date < startDate || date > endDate) throw badRequest('Có món nằm ngoài khoảng ngày của thực đơn');
      return new MealPlanItem({
        planDate: date,
        mealType: check.oneOf(it.mealType, 'Bữa', MEAL_TYPES),
        food: FoodService.get(expert, it.foodId),
        grams: check.number(it.grams, 'Khối lượng', { min: 5, max: 3000 }),
      });
    });
    const ctx = ProfileService.getContext(clientId);
    return MealPlanRepository.insert(
      new MealPlan({
        userId: clientId,
        createdBy: expert.id,
        source: 'EXPERT',
        title: check.string(data.title, 'Tên thực đơn', { min: 3, max: 100 }),
        startDate,
        endDate,
        targetKcal: ctx.target?.calories ?? null,
        note: check.string(data.note, 'Lời dặn', { min: 0, max: 2000, optional: true }),
        items,
      }),
    );
  },

  assertExpertOf(expert, clientId) {
    if (expert.role !== 'EXPERT' || !expert.isVerified()) throw forbidden('Chỉ chuyên gia đã được duyệt mới dùng được chức năng này');
    if (!ConnectionRepository.isActiveBetween(Number(clientId), expert.id)) throw forbidden('Người dùng chưa kết nối với bạn');
  },
};
