import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';
import { getDb, closeDb, q, transaction } from './database.js';
import { FOODS } from './data/foods.js';
import { RECIPES } from './data/recipes.js';
import { EXERCISES } from './data/exercises.js';
import { Food, Recipe, RecipeIngredient } from '../domain/Food.js';
import { NutrientProfile } from '../domain/NutrientProfile.js';
import { User } from '../domain/User.js';
import { BodyMeasurement } from '../domain/Activity.js';
import { FoodRepository } from '../repositories/foodRepository.js';
import { UserRepository } from '../repositories/userRepository.js';
import { MeasurementRepository } from '../repositories/activityRepository.js';
import { MealPlanRepository } from '../repositories/mealPlanRepository.js';
import { ProfileService } from '../services/profileService.js';
import { DiaryService } from '../services/diaryService.js';
import { ActivityService } from '../services/activityService.js';
import { MealPlanService } from '../services/mealPlanService.js';
import { HouseholdService } from '../services/householdService.js';
import { FamilyPlanService } from '../services/familyPlanService.js';
import { FamilyMealService } from '../services/familyMealService.js';
import { HouseholdRepository } from '../repositories/householdRepository.js';
import { AdviceService } from '../services/adviceService.js';
import { ExpertService, ChatService, AppointmentService } from '../services/consultationService.js';
import { addDays, hashString, seededRandom, todayISO } from '../utils/common.js';
import { DEMO_ACCOUNTS } from './demoAccounts.js';
import { DemoClock } from './demoClock.js';

export { DEMO_ACCOUNTS };

function seedCatalog() {
  transaction(() => {
    for (const e of EXERCISES) q.run('INSERT OR IGNORE INTO exercise_types (code, name, category, met) VALUES (?, ?, ?, ?)', e.code, e.name, e.category, e.met);
    for (const f of FOODS) {
      FoodRepository.insert(
        new Food({
          code: f.code,
          name: f.name,
          category: f.category,
          kind: 'INGREDIENT',
          unit: f.unit || 'g',
          servingG: f.servingG,
          servingLabel: f.servingLabel,
          nutrients: new NutrientProfile(f),
          purine: f.purine,
          vegan: f.vegan,
          vegetarian: f.vegetarian,
          priceVnd: f.priceVnd,
          aliases: (f.aliases || []).join(' '),
          source: 'SYSTEM',
        }),
      );
    }
  });
  for (const r of RECIPES) {
    const recipe = new Recipe(
      new Food({ code: r.code, name: r.name, category: 'Món ăn', servingLabel: r.servingLabel, aliases: (r.aliases || []).join(' '), source: 'SYSTEM' }),
      { servings: r.servings, role: r.role, mealTypes: r.mealTypes, instructions: r.instructions },
    );
    for (const [code, grams] of r.ingredients) {
      const ing = FoodRepository.findByCode(code);
      if (!ing) throw new Error(`Công thức ${r.code}: không có nguyên liệu ${code}`);
      recipe.ingredients.push(new RecipeIngredient(ing, grams));
    }
    FoodRepository.saveRecipe(recipe.recompute());
  }
}

/** Sinh nhật ký mẫu: chọn món theo bữa với RNG cố định. */
function seedDiary(user, days, { indulgent = [], rand }) {
  const recipes = FoodRepository.plannableRecipes(user.id);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const role = (r, meal) => recipes.filter((x) => x.role === r && (!meal || x.mealTypes.includes(meal)));
  const rice = FoodRepository.findByCode('com_trang');
  const fruits = FoodRepository.listByCategory(['Trái cây']);
  const today = todayISO();
  for (let d = days; d >= 0; d--) {
    const date = addDays(today, -d);
    const items = [];
    const breakfast = pick(role('ONE_DISH', 'BREAKFAST'));
    items.push({ foodId: breakfast.id, grams: breakfast.servingG, mealType: 'BREAKFAST' });
    for (const meal of ['LUNCH', 'DINNER']) {
      if (rand() < 0.35) {
        const one = pick(role('ONE_DISH', meal));
        items.push({ foodId: one.id, grams: one.servingG, mealType: meal });
      } else {
        items.push({ foodId: rice.id, grams: 150 + Math.round(rand() * 2) * 50, mealType: meal });
        const p = pick(role('PROTEIN', meal));
        items.push({ foodId: p.id, grams: p.servingG, mealType: meal });
        const v = pick([...role('VEG'), ...role('SOUP')]);
        items.push({ foodId: v.id, grams: v.servingG, mealType: meal });
      }
    }
    if (rand() < 0.7) {
      const f = pick(fruits);
      items.push({ foodId: f.id, grams: f.servingG, mealType: 'SNACK' });
    }
    if (indulgent.length && rand() < 0.4) {
      const f = FoodRepository.findByCode(pick(indulgent));
      if (f) items.push({ foodId: f.id, grams: f.servingG, mealType: pick(['SNACK', 'DINNER']) });
    }
    if (d === 0) items.splice(3); // hôm nay: mới ghi bữa sáng + trưa
    DiaryService.addMany(user, { date, items, source: 'MANUAL' });
    const glasses = d === 0 ? 3 : 4 + Math.floor(rand() * 5);
    for (let g = 0; g < glasses; g++) DiaryService.addWater(user, { date, amountMl: 250 });
  }
}

/**
 * GIA ĐÌNH DEMO – nhà chị Minh Anh, ăn chung mâm bữa tối:
 *  - Lê Quốc Bảo (chồng), Lê Văn Phúc (bố chồng: gút + tiểu đường, ăn chay mùng 1 & rằm), Lê Minh Khôi (con, 6 tuổi).
 *  - 14 ngày đã qua: chạy thuật toán mâm rồi ghi nhật ký có nhiễu ±15% (bữa tối ghi dạng "cả mâm").
 *    Một tối cả nhà ăn tôm rang (giàu purin) => ông được loại khỏi món đó khi chia mâm.
 *  - Thực đơn gia đình 14 ngày từ hôm nay.
 */
const FAMILY = [
  { fullName: 'Lê Quốc Bảo', relation: 'Chồng', gender: 'MALE', birthDate: '1995-03-01', heightCm: 172, weightKg: 70, activityLevel: 'MODERATE', goalType: 'MAINTAIN', conditions: [], vegetarianDays: 'NONE' },
  { fullName: 'Lê Văn Phúc', relation: 'Bố chồng', gender: 'MALE', birthDate: '1958-06-02', heightCm: 165, weightKg: 68, activityLevel: 'SEDENTARY', goalType: 'MANAGE_CONDITION', conditions: ['GOUT', 'DIABETES'], vegetarianDays: 'TWO' },
  { fullName: 'Lê Minh Khôi', relation: 'Con', gender: 'MALE', birthDate: '2020-03-10', heightCm: 118, weightKg: 21, activityLevel: 'MODERATE', goalType: 'MAINTAIN', conditions: [], vegetarianDays: 'NONE' },
];

function seedFamily(anh, today) {
  HouseholdService.update(anh, { name: 'Nhà chị Minh Anh', sharedMeals: ['DINNER'], dailyBudgetVnd: 320000 });
  for (const m of FAMILY) HouseholdService.addMember(anh, { ...m, dietType: 'NORMAL', excludedKeywords: [] });
  seedFamilyHistory(anh, today);
}

/** 14 ngày nhật ký (bữa tối ghi cả mâm) + thực đơn gia đình 14 ngày, tính theo ngày `today`. */
function seedFamilyHistory(anh, today) {
  const { members } = HouseholdService.members(anh);
  const household = HouseholdRepository.findByOwner(anh.id);
  const rand = seededRandom(hashString('family'));
  const days = 14;
  const start = addDays(today, -days);
  const { items } = FamilyPlanService.buildItems(anh, { startDate: start, days: days + 1 }, { seed: 'history' });
  const noisy = (g) => Math.max(10, Math.round((g * (0.85 + rand() * 0.3)) / 5) * 5);
  const shrimpNight = addDays(today, -3);

  for (let d = days; d >= 0; d--) {
    const date = addDays(today, -d);
    const dayItems = items.filter((i) => i.planDate === date && (d > 0 || ['BREAKFAST', 'LUNCH'].includes(i.mealType)));
    // Bữa riêng của từng người
    for (const { user } of members) {
      const own = dayItems.filter((i) => i.memberId === user.id && !i.shared && i.mealType !== 'DINNER');
      if (d > 0 && rand() < 0.25) own.splice(0, own.length, ...own.filter((i) => i.mealType !== 'SNACK'));
      const logs = own.map((i) => ({ foodId: i.food.id, grams: noisy(i.grams), mealType: i.mealType }));
      if (user.id === anh.id && d > 0 && rand() < 0.2) {
        const treat = FoodRepository.findByCode(rand() < 0.5 ? 'tra_sua' : 'banh_flan');
        logs.push({ foodId: treat.id, grams: treat.servingG, mealType: 'SNACK' });
      }
      if (logs.length) DiaryService.addMany(user, { date, items: logs, source: 'MANUAL' });
      const glasses = d === 0 ? 3 : (user.id === anh.id ? 6 : 4) + Math.floor(rand() * 4);
      for (let g = 0; g < glasses; g++) DiaryService.addWater(user, { date, amountMl: 250 });
    }
    if (d === 0) continue;
    // Bữa tối: ghi "cả mâm"
    if (date === shrimpNight) {
      const dish = (code) => FoodRepository.findByCode(code).id;
      FamilyMealService.create(anh, {
        date,
        mealType: 'DINNER',
        dishes: [
          { foodId: dish('com_trang'), totalGrams: 750 },
          { foodId: dish('tom_rang'), totalGrams: 450 },
          { foodId: dish('rau_muong_xao_toi'), totalGrams: 400 },
          { foodId: dish('canh_chua_ca'), totalGrams: 900 },
        ],
      });
      continue;
    }
    const dinner = dayItems.filter((i) => i.mealType === 'DINNER');
    const dishes = [...new Map(dinner.map((i) => [i.food.id, { food: i.food }])).values()];
    const shares = dinner.map((i) => ({ memberId: i.memberId, foodId: i.food.id, grams: noisy(i.grams) }));
    FamilyMealService.save(anh, { household, date, mealType: 'DINNER', dishes }, shares);
  }
  FamilyPlanService.generate(anh, { startDate: today, days: 14 }, { seed: 'current' });
}

async function seedDemoData() {
  const users = {};
  for (const a of DEMO_ACCOUNTS) {
    users[a.email] = UserRepository.create({ email: a.email, passwordHash: User.hashPassword(a.password), fullName: a.fullName, role: a.role, expert: a.expert });
  }
  const anh = users['demo@vinutri.vn'];
  const hung = users['hung@vinutri.vn'];
  const lan = users['bs.lan@vinutri.vn'];
  const minh = users['hlv.minh@vinutri.vn'];
  const today = todayISO();

  // Hồ sơ người dùng demo
  ProfileService.updateBody(anh.id, { gender: 'FEMALE', birthDate: '1998-05-12', heightCm: 158, weightKg: 60.4, bodyFatPct: null, activityLevel: 'LIGHT' });
  ProfileService.updateGoal(anh.id, { goalType: 'LOSE_WEIGHT', targetWeightKg: 54, weeklyRateKg: 0.5, conditions: [], dietType: 'NORMAL', excludedKeywords: ['sầu riêng'], dailyBudgetVnd: 150000 });
  ProfileService.updateBody(hung.id, { gender: 'MALE', birthDate: '1972-09-03', heightCm: 168, weightKg: 77, bodyFatPct: 27, activityLevel: 'SEDENTARY' });
  ProfileService.updateGoal(hung.id, { goalType: 'MANAGE_CONDITION', targetWeightKg: 70, weeklyRateKg: 0.25, conditions: ['DIABETES', 'GOUT'], dietType: 'NORMAL', excludedKeywords: [], dailyBudgetVnd: 120000 });

  // Lịch sử cân nặng 10 tuần (giảm dần)
  q.run('DELETE FROM body_measurements');
  for (let w = 10; w >= 0; w--) {
    const date = addDays(today, -w * 7);
    MeasurementRepository.insert(new BodyMeasurement({ userId: anh.id, measuredOn: date, weightKg: Math.round((63.2 - (10 - w) * 0.28) * 10) / 10, waistCm: Math.round((78 - (10 - w) * 0.4) * 10) / 10, hipCm: 96 - Math.round((10 - w) * 0.2), bodyFatPct: Math.round((31 - (10 - w) * 0.25) * 10) / 10 }));
    MeasurementRepository.insert(new BodyMeasurement({ userId: hung.id, measuredOn: date, weightKg: Math.round((78.5 - (10 - w) * 0.15) * 10) / 10, waistCm: 98 - Math.round((10 - w) * 0.2), bodyFatPct: 27 }));
  }

  seedFamily(anh, today);
  seedDiary(hung, 13, { rand: seededRandom(hashString('hung')), indulgent: ['gan_heo', 'tom_su', 'nuoc_ngot', 'che_dau_xanh'] });

  // Vận động: kết nối Google Health Connect (giả lập) + vài buổi tập nhập tay
  await ActivityService.connect(anh, 'GOOGLE_HEALTH_CONNECT');
  const gym = q.get("SELECT id FROM exercise_types WHERE code = 'yoga'").id;
  for (const d of [1, 3, 5, 8, 10, 12]) ActivityService.logWorkout(anh, { date: addDays(today, -d), exerciseTypeId: gym, durationMin: 45, note: 'Yoga buổi tối' });

  // Kết nối chuyên gia
  const c1 = ExpertService.requestConnection(anh, { expertId: minh.id, message: 'Chào anh, em muốn giảm 6 kg trong 3 tháng.' });
  ExpertService.respond(minh, c1.id, true);
  const c2 = ExpertService.requestConnection(hung, { expertId: lan.id, message: 'Tôi bị tiểu đường type 2 và gút, cần bác sĩ theo dõi chế độ ăn.' });
  ExpertService.respond(lan, c2.id, true);
  ExpertService.requestConnection(anh, { expertId: lan.id, message: 'Em muốn hỏi thêm về chỉ số mỡ máu.' });

  ChatService.send(minh, c1.id, 'Chào Minh Anh! Anh đã xem nhật ký 2 tuần của em. Năng lượng khá ổn, nhưng em nên tăng đạm buổi sáng nhé.');
  ChatService.send(anh, c1.id, 'Dạ, buổi sáng em hay ăn phở hoặc bánh mì. Em nên thêm gì ạ?');
  ChatService.send(minh, c1.id, 'Thêm 1 quả trứng hoặc 1 hộp sữa chua Hy Lạp. Tối thứ 7 mình call 30 phút để chỉnh lịch tập nhé.');
  const tomorrow = addDays(today, 1);
  AppointmentService.create(minh, c1.id, { scheduledAt: `${tomorrow}T19:30`, durationMin: 30, note: 'Đánh giá tiến trình 2 tuần + lịch tập' });

  ChatService.send(lan, c2.id, 'Chào anh Hùng, tuần qua anh ăn gan heo và tôm khá nhiều, dễ làm tăng axit uric. Tôi sẽ kê thực đơn mới cho anh.');
  ChatService.send(hung, c2.id, 'Cảm ơn bác sĩ, tôi sẽ cố gắng theo thực đơn.');

  // Cảnh báo của các ngày trước coi như người dùng đã xem
  q.run('UPDATE nutrition_alerts SET is_read = 1 WHERE alert_date < ?', today);

  // Thực đơn tự động cho người dùng demo (lời khuyên theo luật, không gọi AI khi seed)
  const plan = await MealPlanService.generate(anh, { startDate: today, days: 7, withAdvice: false });
  const advice = await AdviceService.adviseOnPlan(MealPlanRepository.findById(plan.id), ProfileService.getContext(anh.id), { preferAi: false });
  MealPlanRepository.setAdvice(plan.id, advice.text);

  // Thực đơn trị liệu chuyên gia kê cho anh Hùng
  const draft = MealPlanService.draftForClient(lan, hung.id, { startDate: today, days: 7 });
  MealPlanService.prescribe(lan, hung.id, {
    title: 'Thực đơn trị liệu – Tiểu đường & Gút (tuần 1)',
    startDate: draft.startDate,
    endDate: draft.endDate,
    note: 'Ăn rau trước, tinh bột sau. Dùng gạo lứt. Tránh nội tạng, hải sản có vỏ, nước dùng xương. Uống ≥ 2 lít nước/ngày. Tái khám sau 2 tuần.',
    items: draft.items.map((i) => ({ planDate: i.planDate, mealType: i.mealType, foodId: i.food.id, grams: i.grams })),
  });

  // Mốc thời gian của dữ liệu demo: khi hôm nay > mốc, DemoClock dời dữ liệu cho khớp ngày hiện tại
  DemoClock.markAnchor(today);
}

/**
 * Dựng lại khối dữ liệu gia đình demo cho ngày `today` (gọi sau khi DemoClock dời ngày).
 * Dời ngày dương lịch không dời được ngày ÂM lịch: thực đơn/nhật ký cũ của người ăn chay sẽ lệch khỏi
 * mùng 1, rằm. Vì vậy nhật ký, nước uống, cảnh báo, mâm cơm và thực đơn của cả nhà được sinh lại theo lịch âm mới.
 */
export function rebuildDemoFamily(today = todayISO()) {
  const anh = UserRepository.findByEmail('demo@vinutri.vn');
  const household = anh && HouseholdRepository.findByOwner(anh.id);
  if (!household) return false;
  const ids = HouseholdRepository.members(household.id).map((m) => m.userId);
  const marks = ids.map(() => '?').join(',');
  transaction(() => {
    q.run('DELETE FROM family_plans WHERE household_id = ?', household.id);
    q.run('DELETE FROM family_meals WHERE household_id = ?', household.id);
    q.run(`DELETE FROM diary_entries WHERE user_id IN (${marks})`, ...ids);
    q.run(`DELETE FROM water_logs WHERE user_id IN (${marks})`, ...ids);
    q.run(`DELETE FROM nutrition_alerts WHERE user_id IN (${marks})`, ...ids);
  });
  seedFamilyHistory(anh, today);
  q.run(`UPDATE nutrition_alerts SET is_read = 1 WHERE alert_date < ? AND user_id IN (${marks})`, today, ...ids);
  return true;
}

export async function seedIfEmpty() {
  getDb();
  const hasFoods = q.get('SELECT COUNT(*) AS n FROM foods').n > 0;
  if (!hasFoods) {
    seedCatalog();
    console.log(`[ViNutri] Đã nạp ${FOODS.length} thực phẩm, ${RECIPES.length} công thức, ${EXERCISES.length} loại vận động.`);
  }
  const hasUsers = q.get('SELECT COUNT(*) AS n FROM users').n > 0;
  if (!hasUsers && process.env.SEED_DEMO !== 'false') {
    await seedDemoData();
    console.log('[ViNutri] Đã tạo tài khoản & dữ liệu demo:');
    for (const a of DEMO_ACCOUNTS) console.log(`   ${a.role.padEnd(6)} ${a.email.padEnd(22)} ${a.password}`);
  }
}

// Chạy trực tiếp: node src/db/seed.js [--reset]
if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  if (process.argv.includes('--reset') && config.dbPath !== ':memory:') {
    closeDb();
    for (const suffix of ['', '-wal', '-shm']) fs.rmSync(config.dbPath + suffix, { force: true });
    console.log('[ViNutri] Đã xóa CSDL cũ.');
  }
  await seedIfEmpty();
  closeDb();
}
