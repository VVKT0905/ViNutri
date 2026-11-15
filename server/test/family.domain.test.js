// Kiểm thử đơn vị: trẻ em (Schofield), ngày chay âm lịch, thuật toán mâm cơm gia đình
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:';
process.env.GEMINI_API_KEY = '';

const { BodyProfile } = await import('../src/domain/BodyProfile.js');
const { Goal } = await import('../src/domain/Goal.js');
const { NutritionTarget } = await import('../src/domain/NutritionTarget.js');
const { NutritionStandards } = await import('../src/domain/NutritionStandards.js');
const { addDays, todayISO } = await import('../src/utils/common.js');

/** Ngày sinh để hôm nay đúng `age` tuổi. */
const bornYearsAgo = (age) => {
  const [y, m, d] = todayISO().split('-').map(Number);
  return `${y - age}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

test('Trẻ 6 tuổi nam 21 kg: BMR Schofield = 22.706×21 + 504.3; TDEE có phụ cấp tăng trưởng 1%', () => {
  const kid = new BodyProfile({ userId: 1, gender: 'MALE', birthDate: bornYearsAgo(6), heightCm: 118, weightKg: 21, activityLevel: 'MODERATE' });
  assert.equal(kid.isChild(), true);
  assert.equal(kid.bmrFormula(), 'Schofield (FAO/WHO/UNU)');
  assert.equal(Math.round(kid.calcBMR()), Math.round(22.706 * 21 + 504.3));
  assert.equal(Math.round(kid.calcTDEE()), Math.round((22.706 * 21 + 504.3) * 1.55 * 1.01));
  assert.equal(kid.classifyBMI().code, 'CHILD');
});

test('Trẻ 14 tuổi nữ 45 kg: Schofield nhóm 10–18 tuổi; bỏ qua % mỡ', () => {
  const teen = new BodyProfile({ userId: 1, gender: 'FEMALE', birthDate: bornYearsAgo(14), heightCm: 155, weightKg: 45, bodyFatPct: 22, activityLevel: 'LIGHT' });
  assert.equal(Math.round(teen.calcBMR()), Math.round(13.384 * 45 + 692.6));
});

test('Hạn mức trẻ: không thâm hụt dù mục tiêu giảm cân, natri theo năng lượng (WHO), xơ 14 g/1000 kcal, nước 1200 ml', () => {
  const kid = new BodyProfile({ userId: 1, gender: 'MALE', birthDate: bornYearsAgo(6), heightCm: 118, weightKg: 21, activityLevel: 'LIGHT' });
  const t = NutritionTarget.recommend(kid, new Goal({ userId: 1, goalType: 'LOSE_WEIGHT' }));
  assert.equal(t.calories, Math.round(kid.calcTDEE()));
  assert.ok(t.calories < 1500, 'không áp sàn 1500 kcal của nam giới trưởng thành');
  assert.equal(t.sodiumMaxMg, Math.round(2000 * Math.min(1, t.calories / 2000)));
  assert.equal(t.fiberG, Math.round((14 * t.calories) / 1000));
  assert.equal(t.sugarMaxG, Math.round((t.calories * 0.1) / 4));
  assert.equal(t.waterMl, 1200);
});

test('Vi chất trẻ em theo IOM: 6 tuổi canxi 1000 mg, sắt 10 mg, vitamin C 25 mg', () => {
  assert.deepEqual(NutritionStandards.microRDA('MALE', 6), { calcium: 1000, iron: 10, vitaminD: 15, vitaminC: 25 });
  assert.deepEqual(NutritionStandards.microRDA('FEMALE', 15), { calcium: 1300, iron: 15, vitaminD: 15, vitaminC: 65 });
  // người lớn giữ nguyên như trước
  assert.deepEqual(NutritionStandards.microRDA('FEMALE', 28), { calcium: 800, iron: 18, vitaminD: 15, vitaminC: 75 });
});

test('Người lớn không đổi: vẫn Mifflin-St Jeor và sàn 1200 kcal', () => {
  const p = new BodyProfile({ userId: 1, gender: 'FEMALE', birthDate: '1998-05-12', heightCm: 158, weightKg: 60, activityLevel: 'LIGHT' });
  assert.equal(p.isChild(), false);
  assert.equal(p.bmrFormula(), 'Mifflin-St Jeor');
});

test('Goal.isVegetarianDay: TWO = mùng 1 & rằm; FOUR thêm 14 và ngày cuối tháng âm', () => {
  const two = new Goal({ userId: 1, vegetarianDays: 'TWO' });
  assert.equal(two.isVegetarianDay('2026-03-03'), true); // 15/1
  assert.equal(two.isVegetarianDay('2026-02-17'), true); // 1/1
  assert.equal(two.isVegetarianDay('2026-03-04'), false);
  const four = new Goal({ userId: 1, vegetarianDays: 'FOUR' });
  assert.equal(four.isVegetarianDay('2026-03-02'), true); // 14/1
  assert.equal(four.isVegetarianDay('2026-02-16'), true); // 30/12 – cuối tháng
  assert.equal(new Goal({ userId: 1 }).isVegetarianDay('2026-03-03'), false);
  assert.equal(two.toJSON().vegetarianDays, 'TWO');
});

// ---------- Thuật toán thực đơn (cần CSDL thực phẩm) ----------
process.env.SEED_DEMO = 'false';
const { getDb } = await import('../src/db/database.js');
const { seedIfEmpty } = await import('../src/db/seed.js');
const { FoodRepository } = await import('../src/repositories/foodRepository.js');
const { MealPlanner } = await import('../src/services/mealPlanner.js');
const { seededRandom } = await import('../src/utils/common.js');
getDb();
await seedIfEmpty();

const BASICS = ['Ngũ cốc & tinh bột', 'Trái cây', 'Trứng & sữa', 'Đậu & hạt'];
function plannerFor({ gender = 'MALE', age = 40, weightKg = 65, heightCm = 168, activityLevel = 'LIGHT', goal = {} }, seed = 7) {
  const g = new Goal({ userId: 0, ...goal });
  const body = new BodyProfile({ userId: 0, gender, birthDate: bornYearsAgo(age), heightCm, weightKg, activityLevel });
  return new MealPlanner({ recipes: FoodRepository.plannableRecipes(0), basics: FoodRepository.listByCategory(BASICS), goal: g, target: NutritionTarget.recommend(body, g), random: seededRandom(seed) });
}

test('MealPlanner: ngày rằm (lịch TWO) chỉ chọn món chay; ngày thường thì không bắt buộc', () => {
  const p = plannerFor({ goal: { vegetarianDays: 'TWO' } });
  const ram = p.generate({ startDate: '2026-03-03', days: 1, budgetVnd: 150000 });
  assert.ok(ram.length > 0);
  assert.ok(ram.every((i) => i.food.isChay()), ram.filter((i) => !i.food.isChay()).map((i) => i.food.name).join(', '));
  const normal = p.generate({ startDate: '2026-03-04', days: 1, budgetVnd: 150000 });
  assert.ok(normal.some((i) => !i.food.vegetarian));
});

test('Food.isChay: món chay có trứng (Bánh mì ốp la) không tính là ăn chay; đậu hũ sốt cà chua thì có', () => {
  const recipes = FoodRepository.plannableRecipes(0);
  const opla = recipes.find((r) => r.name === 'Bánh mì ốp la');
  const dauhu = recipes.find((r) => r.name === 'Đậu hũ sốt cà chua (chay)');
  assert.equal(opla.vegetarian, true);
  assert.equal(opla.isChay(), false);
  assert.equal(dauhu.isChay(), true);
  assert.equal(FoodRepository.findByCode('com_trang').isChay(), true);
});

// ---------- Thuật toán mâm cơm gia đình ----------
const { FamilyPlanner } = await import('../src/services/familyPlanner.js');

function demoFamily() {
  const members = [
    { id: 1, planner: plannerFor({ gender: 'MALE', age: 31, weightKg: 70, heightCm: 172, activityLevel: 'MODERATE' }, 1) },
    { id: 2, planner: plannerFor({ gender: 'MALE', age: 68, weightKg: 68, heightCm: 165, activityLevel: 'SEDENTARY', goal: { goalType: 'MANAGE_CONDITION', conditions: ['GOUT', 'DIABETES'], vegetarianDays: 'TWO' } }, 2) },
    { id: 3, planner: plannerFor({ gender: 'MALE', age: 6, weightKg: 21, heightCm: 118, activityLevel: 'MODERATE' }, 3) },
  ];
  const fp = new FamilyPlanner({ members, sharedMeals: ['DINNER'], random: seededRandom(11) });
  return { members, items: fp.generate({ startDate: '2026-03-01', days: 3, budgetVnd: 300000 }) };
}
const fam = demoFamily();
const of = (id, filter = () => true) => fam.items.filter((i) => i.memberId === id && filter(i));

test('FamilyPlanner: ông bị gút + tiểu đường không có món purin cao/nhiều đường; ngày rằm chỉ món chay', () => {
  const grandpa = of(2);
  assert.ok(grandpa.length > 0);
  assert.ok(grandpa.every((i) => i.food.purine !== 'HIGH'), grandpa.filter((i) => i.food.purine === 'HIGH').map((i) => i.food.name).join(', '));
  assert.ok(grandpa.every((i) => i.food.conflictsWith(['GOUT', 'DIABETES']).length === 0));
  const ram = of(2, (i) => i.planDate === '2026-03-03');
  assert.ok(ram.length > 0 && ram.every((i) => i.food.isChay()), ram.filter((i) => !i.food.isChay()).map((i) => i.food.name).join(', '));
});

test('FamilyPlanner: bữa tối là mâm chung (cả nhà có món chung), các bữa khác ăn riêng', () => {
  for (const date of ['2026-03-01', '2026-03-02', '2026-03-03']) {
    const sets = [1, 2, 3].map((id) => new Set(of(id, (i) => i.planDate === date && i.mealType === 'DINNER' && i.shared).map((i) => i.food.id)));
    const common = [...sets[0]].filter((fid) => sets[1].has(fid) && sets[2].has(fid));
    assert.ok(common.length >= 1, `${date}: không có món chung`);
  }
  assert.ok(fam.items.filter((i) => i.mealType !== 'DINNER').every((i) => !i.shared));
});

test('FamilyPlanner: năng lượng trung bình/ngày của từng người trong ±15% hạn mức', () => {
  for (const m of fam.members) {
    const kcal = of(m.id).reduce((s, i) => s + i.food.nutrientsFor(i.grams).kcal, 0) / 3;
    const target = m.planner.target.calories;
    assert.ok(Math.abs(kcal - target) / target <= 0.15, `thành viên ${m.id}: ${Math.round(kcal)} / ${target}`);
  }
});

test('FamilyPlanner: phần cơm của bé 6 tuổi ít hơn của bố trong cùng mâm', () => {
  let compared = 0;
  for (const date of ['2026-03-01', '2026-03-02', '2026-03-03']) {
    const rice = (id) => of(id, (i) => i.planDate === date && i.mealType === 'DINNER' && i.shared && i.food.category === 'Ngũ cốc & tinh bột')[0];
    const dad = rice(1);
    const kid = rice(3);
    if (dad && kid && dad.food.id === kid.food.id) {
      assert.ok(kid.grams < dad.grams, `${date}: bé ${kid.grams} g, bố ${dad.grams} g`);
      compared++;
    }
  }
  assert.ok(compared >= 1, 'có ít nhất một mâm cả bố và bé cùng ăn một loại cơm');
});

const { splitTray } = await import('../src/services/mamSplitter.js');

test('Chia mâm: món không ai ăn được vẫn chia hết (kèm ghi chú), không chia cho 0 người', () => {
  const gout = (id) => ({ id, name: `Người ${id}`, goal: new Goal({ userId: id, conditions: ['GOUT'] }), target: { calories: 2000 } });
  const liver = FoodRepository.findByCode('gan_heo') ?? FoodRepository.plannableRecipes(0).find((r) => r.purine === 'HIGH');
  assert.equal(liver.purine, 'HIGH');
  const r = splitTray({ eaters: [gout(1), gout(2)], dishes: [{ food: liver, totalGrams: 205 }], date: '2026-03-04', mealType: 'DINNER' });
  assert.equal(r.shares.reduce((s, x) => s + x.grams, 0), 205);
  assert.equal(r.shares.length, 2);
  assert.ok(r.notes.some((n) => n.includes('Không ai trong mâm hợp với')));
});
