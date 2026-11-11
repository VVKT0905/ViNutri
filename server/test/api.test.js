// Kiểm thử tích hợp API + kiểm thử đơn vị lớp domain. Chạy: npm test (trong thư mục server)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:';
process.env.GEMINI_API_KEY = '';
process.env.PORT = '0';

let server;
let base;
const tokens = {};

async function call(method, path, { token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const type = res.headers.get('content-type') || '';
  const data = type.includes('json') ? await res.json() : await res.arrayBuffer();
  return { status: res.status, data, type };
}

before(async () => {
  const { getDb } = await import('../src/db/database.js');
  const { seedIfEmpty } = await import('../src/db/seed.js');
  const { createApp } = await import('../src/app.js');
  getDb();
  await seedIfEmpty();
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  for (const [k, email, pw] of [
    ['user', 'demo@vinutri.vn', 'Demo@1234'],
    ['hung', 'hung@vinutri.vn', 'Demo@1234'],
    ['lan', 'bs.lan@vinutri.vn', 'Expert@123'],
    ['minh', 'hlv.minh@vinutri.vn', 'Expert@123'],
    ['hoa', 'cg.hoa@vinutri.vn', 'Expert@123'],
    ['admin', 'admin@vinutri.vn', 'Admin@123'],
  ]) {
    const r = await call('POST', '/auth/login', { body: { email, password: pw } });
    assert.equal(r.status, 200, `login ${email}`);
    tokens[k] = r.data.token;
  }
});

after(() => server?.close());

// ---------- Kiểm thử đơn vị: công thức sinh học ----------
test('BodyProfile: BMI, BMR (Mifflin-St Jeor), TDEE', async () => {
  const { BodyProfile } = await import('../src/domain/BodyProfile.js');
  const p = new BodyProfile({ userId: 1, gender: 'MALE', birthDate: '1996-01-01', heightCm: 175, weightKg: 70, activityLevel: 'MODERATE' });
  assert.equal(Math.round(p.calcBMI() * 10) / 10, 22.9);
  assert.equal(p.classifyBMI().code, 'NORMAL');
  const age = p.getAge('2026-06-01');
  assert.equal(age, 30);
  // 10*70 + 6.25*175 - 5*30 + 5 = 1648.75 (tính theo tuổi hiện tại)
  const expected = 10 * 70 + 6.25 * 175 - 5 * p.getAge() + 5;
  assert.equal(Math.round(p.calcBMR()), Math.round(expected));
  assert.equal(Math.round(p.calcTDEE()), Math.round(expected * 1.55));
});

test('BodyProfile: Katch-McArdle khi có % mỡ', async () => {
  const { BodyProfile } = await import('../src/domain/BodyProfile.js');
  const p = new BodyProfile({ userId: 1, gender: 'FEMALE', birthDate: '2000-01-01', heightCm: 160, weightKg: 60, bodyFatPct: 30 });
  assert.equal(p.bmrFormula(), 'Katch-McArdle');
  assert.equal(Math.round(p.calcBMR()), Math.round(370 + 21.6 * 42));
});

test('NutritionTarget: giảm cân tạo thâm hụt và không dưới mức tối thiểu', async () => {
  const { BodyProfile } = await import('../src/domain/BodyProfile.js');
  const { Goal } = await import('../src/domain/Goal.js');
  const { NutritionTarget } = await import('../src/domain/NutritionTarget.js');
  const p = new BodyProfile({ userId: 1, gender: 'FEMALE', birthDate: '1995-01-01', heightCm: 155, weightKg: 50, activityLevel: 'SEDENTARY' });
  const t = NutritionTarget.recommend(p, new Goal({ userId: 1, goalType: 'LOSE_WEIGHT', weeklyRateKg: 1 }));
  assert.ok(t.calories >= 1200);
  assert.ok(t.calories < p.calcTDEE());
  const keto = NutritionTarget.recommend(p, new Goal({ userId: 1, dietType: 'KETO' }));
  assert.ok(keto.macroPercents().carbs <= 8, 'keto: carbs ~5%');
});

test('Recipe: dinh dưỡng tự tính từ nguyên liệu', async () => {
  const { Food, Recipe, RecipeIngredient } = await import('../src/domain/Food.js');
  const { NutrientProfile } = await import('../src/domain/NutrientProfile.js');
  const rice = new Food({ id: 1, name: 'Cơm', category: 'x', nutrients: new NutrientProfile({ kcal: 130, carbs: 28 }), vegan: true });
  const egg = new Food({ id: 2, name: 'Trứng', category: 'x', nutrients: new NutrientProfile({ kcal: 155, protein: 13, fat: 11 }), vegetarian: true });
  const r = new Recipe(new Food({ name: 'Cơm trứng', category: 'Món ăn' }), { servings: 2, ingredients: [new RecipeIngredient(rice, 300), new RecipeIngredient(egg, 100)] });
  r.recompute();
  assert.equal(Math.round(r.totalNutrients().kcal), 390 + 155);
  assert.equal(r.servingG, 200);
  assert.equal(r.vegan, false);
});

// ---------- Kiểm thử tích hợp API ----------
test('Đăng ký: kiểm tra mật khẩu yếu và email trùng', async () => {
  let r = await call('POST', '/auth/register', { body: { email: 'x@y.vn', password: '123', fullName: 'Test' } });
  assert.equal(r.status, 400);
  r = await call('POST', '/auth/register', { body: { email: 'demo@vinutri.vn', password: 'Abcdef12', fullName: 'Test' } });
  assert.equal(r.status, 409);
  r = await call('POST', '/auth/register', { body: { email: 'new@vinutri.vn', password: 'Abcdef12', fullName: 'Người mới' } });
  assert.equal(r.status, 201);
  assert.ok(r.data.token);
});

test('Hồ sơ: có BMI/BMR/TDEE và hạn mức', async () => {
  const r = await call('GET', '/profile', { token: tokens.user });
  assert.equal(r.status, 200);
  assert.ok(r.data.body.metrics.bmi > 0);
  assert.ok(r.data.target.calories > 1000);
});

test('Hồ sơ: lưu lịch ăn chay âm lịch (vegetarianDays)', async () => {
  const p = await call('GET', '/profile', { token: tokens.hung });
  const goal = { ...p.data.goal, vegetarianDays: 'TWO' };
  const r = await call('PUT', '/profile/goal', { token: tokens.hung, body: goal });
  assert.equal(r.status, 200);
  assert.equal(r.data.goal.vegetarianDays, 'TWO');
  const bad = await call('PUT', '/profile/goal', { token: tokens.hung, body: { ...goal, vegetarianDays: 'DAILY' } });
  assert.equal(bad.status, 400);
  await call('PUT', '/profile/goal', { token: tokens.hung, body: { ...goal, vegetarianDays: 'NONE' } });
});

test('Ngày chay (rằm): gợi ý chỉ món chay; ghi món mặn => cảnh báo nhắc nhẹ', async () => {
  const p = await call('GET', '/profile', { token: tokens.hung });
  await call('PUT', '/profile/goal', { token: tokens.hung, body: { ...p.data.goal, vegetarianDays: 'TWO' } });
  const ram = '2026-03-03'; // 15/1 âm lịch
  const sugg = await call('GET', `/suggestions/next-meal?date=${ram}`, { token: tokens.hung });
  assert.equal(sugg.status, 200);
  assert.ok(sugg.data.items.length > 0);
  assert.ok(sugg.data.items.every((i) => i.food.isChay), sugg.data.items.map((i) => i.food.name).join(', '));
  const ga = (await call('GET', '/foods?q=ga%20luoc', { token: tokens.hung })).data.items[0];
  const add = await call('POST', '/diary', { token: tokens.hung, body: { date: ram, mealType: 'LUNCH', foodId: ga.id, quantity: 1, unit: 'SERVING' } });
  assert.equal(add.status, 201);
  const alerts = await call('GET', `/alerts?date=${ram}`, { token: tokens.hung });
  const veg = alerts.data.items.find((a) => a.alertDate === ram && a.nutrient === 'vegetarian_day');
  assert.ok(veg, 'có cảnh báo ngày chay');
  assert.equal(veg.severity, 'INFO');
  await call('DELETE', `/diary/${add.data.id}`, { token: tokens.hung });
  const after = await call('GET', `/alerts?date=${ram}`, { token: tokens.hung });
  assert.ok(!after.data.items.some((a) => a.alertDate === ram && a.nutrient === 'vegetarian_day'), 'xóa món thì gỡ cảnh báo');
  await call('PUT', '/profile/goal', { token: tokens.hung, body: { ...p.data.goal, vegetarianDays: 'NONE' } });
});

test('Tìm kiếm thực phẩm không dấu', async () => {
  const r = await call('GET', '/foods?q=pho%20bo', { token: tokens.user });
  assert.equal(r.status, 200);
  assert.ok(r.data.items.some((f) => f.name === 'Phở bò'));
});

test('Nhật ký: món hay ăn theo bữa (sắp theo số lần ghi)', async () => {
  const r = await call('GET', '/diary/frequent?mealType=BREAKFAST', { token: tokens.user });
  assert.equal(r.status, 200);
  assert.ok(r.data.items.length > 0 && r.data.items.length <= 12);
  assert.ok(r.data.items.every((f) => f.id && f.name && f.nutrients));
  const counts = r.data.items.map((f) => f.timesLogged);
  assert.deepEqual(counts, [...counts].sort((a, b) => b - a));
  const bad = await call('GET', '/diary/frequent?mealType=BRUNCH', { token: tokens.user });
  assert.equal(bad.status, 400);
});

test('Nhật ký: thêm món, tổng hợp ngày và cảnh báo vượt natri', async () => {
  const foods = await call('GET', '/foods?q=nuoc%20mam', { token: tokens.user });
  const fishSauce = foods.data.items[0];
  const date = '2026-01-15';
  const add = await call('POST', '/diary', { token: tokens.user, body: { date, mealType: 'LUNCH', foodId: fishSauce.id, quantity: 60, unit: 'G' } });
  assert.equal(add.status, 201);
  const day = await call('GET', `/diary?date=${date}`, { token: tokens.user });
  assert.ok(day.data.totals.sodium > 2000);
  const alerts = await call('GET', `/alerts?date=${date}`, { token: tokens.user });
  assert.ok(alerts.data.items.some((a) => a.alertDate === date && a.nutrient === 'sodium'));
  const del = await call('DELETE', `/diary/${add.data.id}`, { token: tokens.user });
  assert.equal(del.status, 204);
  const after = await call('GET', `/alerts?date=${date}`, { token: tokens.user });
  assert.ok(!after.data.items.some((a) => a.alertDate === date && a.nutrient === 'sodium'), 'cảnh báo bị gỡ khi xóa món');
});

test('Thực đơn: thuật toán sinh 3 ngày, năng lượng sát hạn mức, có danh sách đi chợ', async () => {
  const profile = await call('GET', '/profile', { token: tokens.user });
  const r = await call('POST', '/meal-plans/generate', { token: tokens.user, body: { startDate: '2026-02-01', days: 3, withAdvice: true } });
  assert.equal(r.status, 201);
  assert.equal(r.data.days.length, 3);
  for (const d of r.data.days) {
    const ratio = d.nutrients.kcal / profile.data.target.calories;
    assert.ok(ratio > 0.8 && ratio < 1.2, `ngày ${d.date}: ${d.nutrients.kcal} kcal`);
  }
  assert.ok(r.data.aiAdvice, 'có lời khuyên (luật dự phòng khi không có AI)');
  const g = await call('GET', `/meal-plans/${r.data.id}/grocery`, { token: tokens.user });
  assert.ok(g.data.items.length > 5);
});

test('Thực đơn bệnh lý gút: không có món giàu purin', async () => {
  const r = await call('POST', '/meal-plans/generate', { token: tokens.hung, body: { startDate: '2026-02-01', days: 3, withAdvice: false } });
  assert.equal(r.status, 201);
  const ids = r.data.days.flatMap((d) => d.items.map((i) => i.food.id));
  for (const id of new Set(ids)) {
    const f = await call('GET', `/foods/${id}`, { token: tokens.hung });
    assert.notEqual(f.data.purine, 'HIGH', f.data.name);
  }
});

test('Gợi ý bù dinh dưỡng trả về món', async () => {
  const r = await call('GET', '/suggestions/next-meal', { token: tokens.user });
  assert.equal(r.status, 200);
  assert.ok(r.data.meal);
});

test('Báo cáo: JSON, PDF và Excel', async () => {
  const r = await call('GET', '/reports', { token: tokens.user });
  assert.equal(r.status, 200);
  assert.equal(r.data.period.days, 7);
  const pdf = await call('GET', '/reports/export.pdf', { token: tokens.user });
  assert.equal(pdf.status, 200);
  assert.equal(Buffer.from(pdf.data).subarray(0, 4).toString(), '%PDF');
  const xlsx = await call('GET', '/reports/export.xlsx', { token: tokens.user });
  assert.equal(xlsx.status, 200);
  assert.equal(Buffer.from(xlsx.data).subarray(0, 2).toString(), 'PK');
});

test('Phân quyền: chuyên gia chỉ xem khách hàng đã kết nối', async () => {
  const clients = await call('GET', '/expert/clients', { token: tokens.lan });
  assert.equal(clients.status, 200);
  const hung = clients.data[0];
  assert.equal(hung.fullName, 'Trần Văn Hùng');
  const ok = await call('GET', `/expert/clients/${hung.id}`, { token: tokens.lan });
  assert.equal(ok.status, 200);
  const deny = await call('GET', `/expert/clients/${hung.id}`, { token: tokens.minh });
  assert.equal(deny.status, 403);
  const pending = await call('GET', '/expert/clients', { token: tokens.hoa });
  assert.equal(pending.status, 403, 'chuyên gia chưa duyệt bị chặn');
  const userTry = await call('GET', '/admin/stats', { token: tokens.user });
  assert.equal(userTry.status, 403);
});

test('Người dùng hủy kết nối => chuyên gia mất quyền xem', async () => {
  const conns = await call('GET', '/connections', { token: tokens.hung });
  const c = conns.data.find((x) => x.status === 'ACCEPTED');
  const rv = await call('POST', `/connections/${c.id}/revoke`, { token: tokens.hung });
  assert.equal(rv.status, 200);
  const me = await call('GET', '/auth/me', { token: tokens.hung });
  const deny = await call('GET', `/expert/clients/${me.data.user.id}`, { token: tokens.lan });
  assert.equal(deny.status, 403);
});

test('Quản trị: duyệt chuyên gia và khóa tài khoản', async () => {
  const pend = await call('GET', '/admin/experts?status=PENDING', { token: tokens.admin });
  const hoa = pend.data.find((e) => e.email === 'cg.hoa@vinutri.vn');
  const ap = await call('POST', `/admin/experts/${hoa.id}/approve`, { token: tokens.admin });
  assert.equal(ap.data.expert.verificationStatus, 'APPROVED');
  const users = await call('GET', '/admin/users?q=new@vinutri', { token: tokens.admin });
  const lock = await call('POST', `/admin/users/${users.data[0].id}/lock`, { token: tokens.admin });
  assert.equal(lock.data.status, 'LOCKED');
  const login = await call('POST', '/auth/login', { body: { email: 'new@vinutri.vn', password: 'Abcdef12' } });
  assert.equal(login.status, 403);
});

test('Nhận diện ảnh: không có API key => giả lập và khớp CSDL', async () => {
  const fd = new FormData();
  fd.append('image', new Blob([Buffer.alloc(4001, 1)], { type: 'image/jpeg' }), 'meal.jpg');
  const res = await fetch(base + '/foods/recognize', { method: 'POST', headers: { Authorization: `Bearer ${tokens.user}` }, body: fd });
  const data = await res.json();
  assert.equal(res.status, 200);
  assert.equal(data.mode, 'mock');
  assert.ok(data.items.length >= 1);
  assert.ok(data.items.every((i) => i.food), 'mọi món mẫu đều khớp CSDL');
});
