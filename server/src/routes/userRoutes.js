import { Router } from 'express';
import multer from 'multer';
import { config } from '../config.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { loginIpLimiter, loginLimiter, registerLimiter } from '../middleware/security.js';
import { actAs } from '../middleware/actAs.js';
import { Dependent } from '../domain/User.js';
import { formatLunar, solarToLunar } from '../domain/LunarCalendar.js';
import { todayISO } from '../utils/common.js';
import { AuthService } from '../services/authService.js';
import { ProfileService } from '../services/profileService.js';
import { FoodService } from '../services/foodService.js';
import { DiaryService } from '../services/diaryService.js';
import { AlertService } from '../services/alertService.js';
import { ActivityService } from '../services/activityService.js';
import { MealPlanService } from '../services/mealPlanService.js';
import { SuggestionService } from '../services/suggestionService.js';
import { ReportService } from '../services/reportService.js';
import { AdviceService } from '../services/adviceService.js';
import { ActivityLevel, Condition, DietType, GoalType, HealthProvider, ExpertType, RecipeRole } from '../domain/enums.js';
import { NUTRIENT_META } from '../domain/NutrientProfile.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxUploadBytes } });
const r = Router();
const onlyUser = requireRole('USER');

// ========== Công khai ==========
r.get('/meta', (_req, res) => {
  res.json({
    activityLevels: ActivityLevel,
    goalTypes: GoalType,
    dietTypes: DietType,
    conditions: Condition,
    healthProviders: HealthProvider,
    expertTypes: ExpertType,
    recipeRoles: RecipeRole,
    nutrients: NUTRIENT_META,
    categories: FoodService.CATEGORIES,
    aiAvailable: AdviceService.isAiAvailable(),
    today: (() => {
      const iso = todayISO();
      const lunar = solarToLunar(iso);
      return { iso, lunar: { ...lunar, label: formatLunar(lunar) } };
    })(),
  });
});
r.post('/auth/register', registerLimiter, (req, res) => res.status(201).json(AuthService.register(req.body || {})));
r.post('/auth/login', loginIpLimiter, loginLimiter, (req, res) => res.json(AuthService.login(req.body || {})));

// ========== Cần đăng nhập ==========
r.use(requireAuth);
r.use(actAs);
r.get('/auth/me', (req, res) => res.json({ user: req.user }));
r.post('/auth/change-password', (req, res) => res.json({ ok: true, ...AuthService.changePassword(req.user, req.body || {}) }));
r.post('/auth/logout-all', (req, res) => {
  AuthService.logoutAll(req.user);
  res.json({ ok: true });
});
r.delete('/auth/me', (req, res) => {
  AuthService.deleteAccount(req.user, req.body || {});
  res.json({ ok: true });
});

// ----- Nhóm 1: Hồ sơ, chỉ số, mục tiêu, hạn mức -----
r.get('/profile', onlyUser, (req, res) => res.json(ProfileService.getProfile(req.user.id)));
r.put('/profile/body', onlyUser, (req, res) => res.json(ProfileService.updateBody(req.user.id, req.body || {}, { minAge: req.user instanceof Dependent ? 2 : 10 })));
r.put('/profile/goal', onlyUser, (req, res) => res.json(ProfileService.updateGoal(req.user.id, req.body || {})));
r.put('/profile/targets', onlyUser, (req, res) => res.json(ProfileService.setCustomTargets(req.user.id, req.body || {})));
r.post('/profile/targets/reset', onlyUser, (req, res) => res.json(ProfileService.resetTargets(req.user.id)));
r.put('/profile/settings', onlyUser, (req, res) => res.json(ProfileService.updateSettings(req.user.id, req.body || {})));

// ----- Nhóm 2: Thực phẩm -----
r.get('/foods', (req, res) => res.json(FoodService.search(req.user, req.query)));
r.get('/foods/categories', (_req, res) => res.json(FoodService.categories()));
r.get('/foods/barcode/:code', async (req, res) => res.json(await FoodService.lookupBarcode(req.user, req.params.code)));
r.post('/foods/recognize', onlyUser, upload.single('image'), async (req, res) => res.json(await FoodService.recognizeImage(req.user, req.file?.buffer, req.file?.mimetype)));
r.post('/foods/recipes', (req, res) => res.status(201).json(FoodService.saveRecipe(req.user, req.body || {})));
r.get('/foods/:id', (req, res) => res.json(FoodService.get(req.user, req.params.id)));
r.post('/foods', (req, res) => res.status(201).json(FoodService.create(req.user, req.body || {})));
r.put('/foods/:id', (req, res) => res.json(FoodService.update(req.user, req.params.id, req.body || {})));
r.delete('/foods/:id', (req, res) => {
  FoodService.remove(req.user, req.params.id);
  res.status(204).end();
});

// ----- Nhóm 3: Nhật ký ăn uống, nước, cảnh báo -----
r.get('/diary/frequent', onlyUser, (req, res) => res.json({ items: DiaryService.frequentFoods(req.user, req.query.mealType) }));
r.get('/diary', onlyUser, (req, res) => res.json(DiaryService.getDay(req.user.id, req.query.date)));
r.post('/diary', onlyUser, (req, res) => res.status(201).json(DiaryService.addEntry(req.user, req.body || {})));
r.post('/diary/batch', onlyUser, (req, res) => res.status(201).json(DiaryService.addMany(req.user, req.body || {})));
r.put('/diary/:id', onlyUser, (req, res) => res.json(DiaryService.updateEntry(req.user, req.params.id, req.body || {})));
r.delete('/diary/:id', onlyUser, (req, res) => {
  DiaryService.deleteEntry(req.user, req.params.id);
  res.status(204).end();
});
r.post('/water', onlyUser, (req, res) => res.status(201).json(DiaryService.addWater(req.user, req.body || {})));
r.delete('/water/:id', onlyUser, (req, res) => {
  DiaryService.deleteWater(req.user, req.params.id);
  res.status(204).end();
});
r.get('/alerts', onlyUser, (req, res) =>
  res.json(AlertService.list(req.user.id, { unreadOnly: req.query.unread === 'true', date: req.query.date || null, limit: Math.min(100, Number(req.query.limit) || 50) })),
);
r.post('/alerts/read-all', onlyUser, (req, res) => {
  AlertService.markAllRead(req.user.id);
  res.json({ ok: true });
});
r.post('/alerts/:id/read', onlyUser, (req, res) => {
  AlertService.markRead(req.user.id, Number(req.params.id));
  res.json({ ok: true });
});

// ----- Nhóm 4: Vận động, đồng bộ sức khỏe, tiến trình -----
r.get('/exercise/types', (_req, res) => res.json(ActivityService.listTypes()));
r.get('/workouts', onlyUser, (req, res) => res.json(ActivityService.listWorkouts(req.user.id, req.query)));
r.post('/workouts', onlyUser, (req, res) => res.status(201).json(ActivityService.logWorkout(req.user, req.body || {})));
r.delete('/workouts/:id', onlyUser, (req, res) => {
  ActivityService.deleteWorkout(req.user, req.params.id);
  res.status(204).end();
});
r.get('/health/connections', onlyUser, (req, res) => res.json(ActivityService.connections(req.user.id)));
r.post('/health/connect', onlyUser, async (req, res) => res.json(await ActivityService.connect(req.user, req.body?.provider)));
r.post('/health/disconnect', onlyUser, (req, res) => res.json(ActivityService.disconnect(req.user, req.body?.provider)));
r.post('/health/sync', onlyUser, async (req, res) => res.json(await ActivityService.sync(req.user, req.body?.provider)));
r.get('/health/metrics', onlyUser, (req, res) => res.json(ActivityService.metrics(req.user.id, req.query)));
r.get('/progress', onlyUser, (req, res) => res.json(ActivityService.progress(req.user.id, req.query)));
r.post('/measurements', onlyUser, (req, res) => res.status(201).json(ActivityService.addMeasurement(req.user, req.body || {})));
r.delete('/measurements/:id', onlyUser, (req, res) => {
  ActivityService.deleteMeasurement(req.user, req.params.id);
  res.status(204).end();
});

// ----- Nhóm 5: Thực đơn, đi chợ, gợi ý bù dinh dưỡng -----
r.get('/meal-plans', onlyUser, (req, res) => res.json(MealPlanService.list(req.user)));
r.post('/meal-plans/generate', onlyUser, async (req, res) => res.status(201).json(await MealPlanService.generate(req.user, req.body || {})));
r.get('/meal-plans/:id', (req, res) => res.json(MealPlanService.get(req.user, req.params.id)));
r.delete('/meal-plans/:id', (req, res) => {
  MealPlanService.remove(req.user, req.params.id);
  res.status(204).end();
});
r.post('/meal-plans/:id/advice', async (req, res) => res.json(await MealPlanService.refreshAdvice(req.user, req.params.id)));
r.post('/meal-plans/:id/apply', onlyUser, (req, res) => res.status(201).json(MealPlanService.applyToDiary(req.user, req.params.id, req.body?.date)));
r.get('/meal-plans/:id/grocery', (req, res) => res.json(MealPlanService.grocery(req.user, req.params.id, req.query)));
r.put('/meal-plans/:id/grocery/:foodId', onlyUser, (req, res) => {
  MealPlanService.setGroceryCheck(req.user, req.params.id, req.params.foodId, req.body?.checked);
  res.json({ ok: true });
});
r.get('/suggestions/next-meal', onlyUser, (req, res) => res.json(SuggestionService.suggest(req.user, req.query.date)));

// ----- Nhóm 6: Báo cáo & xuất file -----
r.get('/reports', onlyUser, (req, res) => res.json(ReportService.publicView(ReportService.build(req.user.id, req.query))));
r.get('/reports/export.pdf', onlyUser, async (req, res) => {
  const report = ReportService.build(req.user.id, req.query);
  const pdf = await ReportService.exportPdf(report);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="ViNutri_BaoCao_${report.period.from}_${report.period.to}.pdf"`);
  res.send(pdf);
});
r.get('/reports/export.xlsx', onlyUser, async (req, res) => {
  const report = ReportService.build(req.user.id, req.query);
  const xlsx = await ReportService.exportExcel(report);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="ViNutri_BaoCao_${report.period.from}_${report.period.to}.xlsx"`);
  res.send(xlsx);
});

export default r;
