import { DiaryEntry, DailySummary, WaterLog } from '../domain/Tracking.js';
import { MEAL_TYPES } from '../domain/enums.js';
import { DiaryRepository, WaterRepository } from '../repositories/trackingRepository.js';
import { ExerciseRepository } from '../repositories/activityRepository.js';
import { FoodService } from './foodService.js';
import { ProfileService } from './profileService.js';
import { AlertService } from './alertService.js';
import { addDays, check, forbidden, notFound, nowTimeHM, todayISO } from '../utils/common.js';

const SOURCES = ['MANUAL', 'BARCODE', 'AI_PHOTO', 'MEAL_PLAN', 'SUGGESTION', 'FAMILY_MEAL'];

export const DiaryService = {
  /** Tổng hợp ngày: nhật ký 4 bữa, nước, vận động, hạn mức còn lại. */
  getDay(userId, date) {
    const day = check.date(date || todayISO());
    const { target, settings } = ProfileService.getContext(userId);
    return new DailySummary({
      date: day,
      entries: DiaryRepository.listByDate(userId, day),
      waterLogs: WaterRepository.listByDate(userId, day),
      workouts: ExerciseRepository.listWorkouts(userId, day, day),
      target,
      countExerciseKcal: settings.countExerciseKcal,
    });
  },

  /** Món hay ăn ở bữa này (30 ngày gần nhất) – hiển thị sẵn khi mở hộp thêm món. */
  frequentFoods(user, mealType) {
    const meal = check.oneOf(mealType, 'Bữa ăn', MEAL_TYPES);
    const since = addDays(todayISO(), -30);
    return DiaryRepository.frequentFoods(user.id, meal, since)
      .filter(({ food }) => food.isVisibleTo(user))
      .map(({ food, times }) => ({ ...food.toJSON(), timesLogged: times }));
  },

  addEntry(user, data) {
    const date = check.date(data.date || todayISO());
    const food = FoodService.get(user, data.foodId);
    const unit = check.oneOf(data.unit ?? 'SERVING', 'Đơn vị', ['G', 'ML', 'SERVING']);
    const quantity = check.number(data.quantity, 'Số lượng', { min: 0.01, max: 10000 });
    const entry = new DiaryEntry({
      userId: user.id,
      logDate: date,
      mealType: check.oneOf(data.mealType, 'Bữa ăn', MEAL_TYPES),
      food,
      quantity,
      unit,
      grams: food.toGrams(quantity, unit),
      source: check.oneOf(data.source ?? 'MANUAL', 'Nguồn', SOURCES),
    });
    const saved = DiaryRepository.insert(entry);
    this._afterChange(user.id, date, food.name);
    return saved;
  },

  /** Thêm nhiều món cùng lúc (xác nhận kết quả AI, áp dụng thực đơn). */
  addMany(user, { date, mealType, items, source = 'MANUAL' }) {
    const day = check.date(date || todayISO());
    if (!Array.isArray(items) || !items.length) throw notFound('Không có món nào để thêm');
    const saved = items.slice(0, 30).map((it) => {
      const food = FoodService.get(user, it.foodId);
      const grams = check.number(it.grams, 'Khối lượng', { min: 1, max: 5000 });
      return DiaryRepository.insert(
        new DiaryEntry({ userId: user.id, logDate: day, mealType: check.oneOf(it.mealType ?? mealType, 'Bữa ăn', MEAL_TYPES), food, quantity: grams, unit: food.unit === 'ml' ? 'ML' : 'G', grams, source: check.oneOf(source, 'Nguồn', SOURCES) }),
      );
    });
    this._afterChange(user.id, day, saved[0]?.food.name);
    return saved;
  },

  updateEntry(user, id, data) {
    const entry = this._own(user, id);
    if (data.mealType) entry.mealType = check.oneOf(data.mealType, 'Bữa ăn', MEAL_TYPES);
    if (data.quantity != null || data.unit) {
      entry.unit = check.oneOf(data.unit ?? entry.unit, 'Đơn vị', ['G', 'ML', 'SERVING']);
      entry.quantity = check.number(data.quantity ?? entry.quantity, 'Số lượng', { min: 0.01, max: 10000 });
      entry.grams = entry.food.toGrams(entry.quantity, entry.unit);
    }
    const saved = DiaryRepository.update(entry);
    this._afterChange(user.id, entry.logDate);
    return saved;
  },

  deleteEntry(user, id) {
    const entry = this._own(user, id);
    DiaryRepository.delete(entry.id);
    this._afterChange(user.id, entry.logDate);
  },

  addWater(user, { date, amountMl }) {
    const log = new WaterLog({ userId: user.id, logDate: check.date(date || todayISO()), amountMl: check.number(amountMl, 'Lượng nước (ml)', { min: 10, max: 3000 }) });
    return WaterRepository.insert(log);
  },

  deleteWater(user, id) {
    const w = WaterRepository.findById(Number(id));
    if (!w) throw notFound();
    if (w.userId !== user.id) throw forbidden();
    WaterRepository.delete(w.id);
  },

  _own(user, id) {
    const entry = DiaryRepository.findById(Number(id));
    if (!entry) throw notFound('Không tìm thấy mục nhật ký');
    if (entry.userId !== user.id) throw forbidden();
    return entry;
  },

  /** Sau mỗi thay đổi: đánh giá cảnh báo; kiểm tra khung giờ IF nếu ghi cho hôm nay. */
  _afterChange(userId, date, foodName = null) {
    AlertService.evaluateDay(userId, date);
    const today = todayISO();
    if (foodName && date === today) {
      const { goal } = ProfileService.getContext(userId);
      const now = nowTimeHM();
      if (!goal.isWithinEatingWindow(now)) AlertService.flagFasting(userId, date, now, foodName);
    }
    if (date <= today) AlertService.checkDeficiencies(userId, today);
  },
};
