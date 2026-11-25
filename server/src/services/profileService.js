import { BodyProfile } from '../domain/BodyProfile.js';
import { Goal, VegetarianDays } from '../domain/Goal.js';
import { NutritionTarget } from '../domain/NutritionTarget.js';
import { BodyMeasurement } from '../domain/Activity.js';
import { ActivityLevel, Condition, DietType, GoalType } from '../domain/enums.js';
import { ProfileRepository } from '../repositories/profileRepository.js';
import { MeasurementRepository } from '../repositories/activityRepository.js';
import { badRequest, check, todayISO } from '../utils/common.js';

export const ProfileService = {
  /** Toàn bộ ngữ cảnh dinh dưỡng của người dùng (dùng chung cho nhiều service). */
  getContext(userId) {
    const body = ProfileRepository.getBody(userId);
    const goal = ProfileRepository.getGoal(userId);
    let target = ProfileRepository.getTarget(userId);
    if (!target && body.isComplete()) {
      target = NutritionTarget.recommend(body, goal);
      ProfileRepository.saveTarget(target);
    }
    return { body, goal, target, settings: ProfileRepository.getSettings(userId) };
  },

  getProfile(userId) {
    const ctx = this.getContext(userId);
    return { ...ctx, recommended: ctx.body.isComplete() ? NutritionTarget.recommend(ctx.body, ctx.goal) : null };
  },

  /** @param {{minAge?: number}} opts  thành viên gia đình phụ thuộc được phép từ 2 tuổi */
  updateBody(userId, data, { minAge = 10 } = {}) {
    const today = todayISO();
    const birthDate = check.date(data.birthDate, 'Ngày sinh');
    const profile = new BodyProfile({
      userId,
      gender: check.oneOf(data.gender, 'Giới tính', ['MALE', 'FEMALE']),
      birthDate,
      heightCm: check.number(data.heightCm, 'Chiều cao (cm)', { min: 60, max: 250 }),
      weightKg: check.number(data.weightKg, 'Cân nặng (kg)', { min: 8, max: 350 }),
      bodyFatPct: check.number(data.bodyFatPct, 'Tỷ lệ mỡ (%)', { min: 3, max: 70, optional: true }),
      activityLevel: check.oneOf(data.activityLevel, 'Mức độ vận động', Object.keys(ActivityLevel)),
    });
    const age = profile.getAge(today);
    if (age < minAge || age > 100) throw badRequest(`Ứng dụng hỗ trợ người dùng từ ${minAge} đến 100 tuổi`);
    // Ngưỡng tối thiểu theo tuổi: trẻ nhỏ 2–5 tuổi chỉ 12–18 kg; người lớn dưới 20 kg / 80 cm là nhập sai
    if (!profile.isChild(today) && profile.weightKg < 20) throw badRequest('Cân nặng (kg) không hợp lệ (20 – 350)');
    if (!profile.isChild(today) && profile.heightCm < 80) throw badRequest('Chiều cao (cm) không hợp lệ (80 – 250)');

    const previous = ProfileRepository.getBody(userId);
    ProfileRepository.saveBody(profile);
    // Ghi nhận cân nặng mới vào lịch sử tiến trình
    if (previous.weightKg !== profile.weightKg || previous.bodyFatPct !== profile.bodyFatPct) {
      MeasurementRepository.insert(new BodyMeasurement({ userId, measuredOn: today, weightKg: profile.weightKg, bodyFatPct: profile.bodyFatPct, note: 'Cập nhật hồ sơ' }));
    }
    this._refreshTargetIfAuto(userId);
    return this.getProfile(userId);
  },

  updateGoal(userId, data) {
    const conditions = Array.isArray(data.conditions) ? data.conditions : [];
    for (const c of conditions) check.oneOf(c, 'Bệnh lý', Object.keys(Condition));
    const goal = new Goal({
      userId,
      goalType: check.oneOf(data.goalType, 'Mục tiêu', Object.keys(GoalType)),
      targetWeightKg: check.number(data.targetWeightKg, 'Cân nặng mục tiêu', { min: 20, max: 350, optional: true }),
      weeklyRateKg: check.number(data.weeklyRateKg ?? 0.5, 'Tốc độ thay đổi (kg/tuần)', { min: 0.1, max: 1 }),
      conditions: [...new Set(conditions)],
      dietType: check.oneOf(data.dietType, 'Chế độ ăn', Object.keys(DietType)),
      eatingStart: check.time(data.eatingStart ?? '12:00', 'Giờ bắt đầu ăn'),
      eatingEnd: check.time(data.eatingEnd ?? '20:00', 'Giờ kết thúc ăn'),
      excludedKeywords: (Array.isArray(data.excludedKeywords) ? data.excludedKeywords : [])
        .map((s) => String(s).trim())
        .filter(Boolean)
        .slice(0, 30),
      dailyBudgetVnd: check.number(data.dailyBudgetVnd ?? 150000, 'Ngân sách/ngày', { min: 20000, max: 5000000 }),
      vegetarianDays: check.oneOf(data.vegetarianDays ?? 'NONE', 'Lịch ăn chay', Object.keys(VegetarianDays)),
    });
    ProfileRepository.saveGoal(goal);
    this._refreshTargetIfAuto(userId);
    return this.getProfile(userId);
  },

  /** Người dùng tự chỉnh hạn mức macro/micro. */
  setCustomTargets(userId, data) {
    const t = new NutritionTarget({
      userId,
      calories: check.number(data.calories, 'Năng lượng', { min: 800, max: 6000 }),
      proteinG: check.number(data.proteinG, 'Protein', { min: 10, max: 400 }),
      carbsG: check.number(data.carbsG, 'Carbs', { min: 10, max: 900 }),
      fatG: check.number(data.fatG, 'Fat', { min: 10, max: 400 }),
      fiberG: check.number(data.fiberG, 'Chất xơ', { min: 5, max: 100 }),
      sugarMaxG: check.number(data.sugarMaxG, 'Đường tối đa', { min: 5, max: 200 }),
      sodiumMaxMg: check.number(data.sodiumMaxMg, 'Natri tối đa', { min: 500, max: 6000 }),
      satFatMaxG: check.number(data.satFatMaxG, 'Béo bão hòa tối đa', { min: 5, max: 100 }),
      waterMl: check.number(data.waterMl, 'Nước', { min: 500, max: 8000 }),
      isCustom: true,
    });
    ProfileRepository.saveTarget(t);
    return this.getProfile(userId);
  },

  resetTargets(userId) {
    const { body, goal } = this.getContext(userId);
    if (!body.isComplete()) throw badRequest('Hãy nhập đầy đủ chỉ số cơ thể trước');
    ProfileRepository.saveTarget(NutritionTarget.recommend(body, goal));
    return this.getProfile(userId);
  },

  updateSettings(userId, data) {
    const cur = ProfileRepository.getSettings(userId);
    const s = {
      waterReminderEnabled: data.waterReminderEnabled ?? cur.waterReminderEnabled,
      waterIntervalMin: check.number(data.waterIntervalMin ?? cur.waterIntervalMin, 'Chu kỳ nhắc', { min: 15, max: 240 }),
      reminderStart: check.time(data.reminderStart ?? cur.reminderStart, 'Giờ bắt đầu nhắc'),
      reminderEnd: check.time(data.reminderEnd ?? cur.reminderEnd, 'Giờ kết thúc nhắc'),
      countExerciseKcal: data.countExerciseKcal ?? cur.countExerciseKcal,
      aiAdviceEnabled: data.aiAdviceEnabled ?? cur.aiAdviceEnabled,
    };
    ProfileRepository.saveSettings(userId, s);
    return s;
  },

  _refreshTargetIfAuto(userId) {
    const body = ProfileRepository.getBody(userId);
    const goal = ProfileRepository.getGoal(userId);
    const current = ProfileRepository.getTarget(userId);
    if (body.isComplete() && (!current || !current.isCustom)) ProfileRepository.saveTarget(NutritionTarget.recommend(body, goal));
  },
};
