// Kiểm thử tích hợp: hộ gia đình, thành viên phụ thuộc, ủy quyền xem hồ sơ (X-Acting-As), mâm cơm
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:';
process.env.GEMINI_API_KEY = '';
process.env.PORT = '0';

let server;
let base;
const tokens = {};
let q;

async function call(method, path, { token, body, actAs } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  if (actAs) headers['X-Acting-As'] = String(actAs);
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const type = res.headers.get('content-type') || '';
  const data = type.includes('json') ? await res.json() : null;
  return { status: res.status, data };
}

const KID = { fullName: 'Lê Minh Khôi', relation: 'Con', gender: 'MALE', birthDate: '2020-03-10', heightCm: 118, weightKg: 21, activityLevel: 'MODERATE', goalType: 'MAINTAIN', conditions: [], dietType: 'NORMAL', vegetarianDays: 'NONE', excludedKeywords: [] };
const GRANDPA = { fullName: 'Lê Văn Phúc', relation: 'Bố', gender: 'MALE', birthDate: '1958-06-02', heightCm: 165, weightKg: 68, activityLevel: 'SEDENTARY', goalType: 'MANAGE_CONDITION', conditions: ['GOUT', 'DIABETES'], dietType: 'NORMAL', vegetarianDays: 'TWO', excludedKeywords: [] };

before(async () => {
  ({ q } = await import('../src/db/database.js'));
  const { getDb } = await import('../src/db/database.js');
  const { seedIfEmpty } = await import('../src/db/seed.js');
  const { createApp } = await import('../src/app.js');
  getDb();
  await seedIfEmpty();
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  for (const [k, email, pw] of [
    ['hung', 'hung@vinutri.vn', 'Demo@1234'],
    ['lan', 'bs.lan@vinutri.vn', 'Expert@123'],
    ['admin', 'admin@vinutri.vn', 'Admin@123'],
  ]) {
    tokens[k] = (await call('POST', '/auth/login', { body: { email, password: pw } })).data.token;
  }
  const reg = await call('POST', '/auth/register', { body: { email: 'me@giadinh.vn', password: 'Nha12345', fullName: 'Nguyễn Thu Hà' } });
  tokens.me = reg.data.token;
  await call('PUT', '/profile/body', { token: tokens.me, body: { gender: 'FEMALE', birthDate: '1990-01-01', heightCm: 158, weightKg: 58, activityLevel: 'LIGHT' } });
});

after(() => server?.close());

const ids = {};

test('Gia đình: chưa có hộ => chỉ có bản thân (Tôi)', async () => {
  const r = await call('GET', '/household', { token: tokens.me });
  assert.equal(r.status, 200);
  assert.equal(r.data.household, null);
  assert.equal(r.data.members.length, 1);
  assert.equal(r.data.members[0].isSelf, true);
});

test('Gia đình: thêm con 6 tuổi => có hạn mức riêng, isChild = true', async () => {
  const r = await call('POST', '/household/members', { token: tokens.me, body: KID });
  assert.equal(r.status, 201);
  assert.equal(r.data.isChild, true);
  assert.equal(r.data.relation, 'Con');
  assert.ok(r.data.targetKcal > 1000 && r.data.targetKcal < 1900, String(r.data.targetKcal));
  ids.kid = r.data.id;
  const g = await call('POST', '/household/members', { token: tokens.me, body: GRANDPA });
  assert.equal(g.status, 201);
  assert.equal(g.data.vegetarianDays, 'TWO');
  ids.grandpa = g.data.id;
  const h = await call('GET', '/household', { token: tokens.me });
  assert.ok(h.data.household);
  assert.deepEqual(h.data.household.sharedMeals, ['DINNER']);
  assert.equal(h.data.members.length, 3);
});

test('Gia đình: dữ liệu thành viên sai bị từ chối (trẻ dưới 2 tuổi)', async () => {
  const r = await call('POST', '/household/members', { token: tokens.me, body: { ...KID, birthDate: '2026-01-01' } });
  assert.equal(r.status, 400);
  // giao dịch hoàn tác: không để lại tài khoản phụ thuộc mồ côi
  const owner = q.get("SELECT id FROM users WHERE email = 'me@giadinh.vn'").id;
  assert.equal(q.get('SELECT COUNT(*) AS n FROM users WHERE managed_by = ?', owner).n, 2);
});

test('Gia đình: cài đặt bữa ăn chung & ngân sách', async () => {
  const ok = await call('PUT', '/household', { token: tokens.me, body: { name: 'Nhà chị Hà', sharedMeals: ['LUNCH', 'DINNER'], dailyBudgetVnd: 280000 } });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.data.household.sharedMeals, ['LUNCH', 'DINNER']);
  const bad = await call('PUT', '/household', { token: tokens.me, body: { name: 'Nhà', sharedMeals: ['BRUNCH'], dailyBudgetVnd: 280000 } });
  assert.equal(bad.status, 400);
  await call('PUT', '/household', { token: tokens.me, body: { name: 'Nhà chị Hà', sharedMeals: ['DINNER'], dailyBudgetVnd: 280000 } });
});

test('Gia đình: thành viên phụ thuộc không đăng nhập được', async () => {
  const email = q.get('SELECT email FROM users WHERE id = ?', ids.kid).email;
  assert.match(email, /\.invalid$/);
  const r = await call('POST', '/auth/login', { body: { email, password: '' } });
  assert.equal(r.status, 401);
  const r2 = await call('POST', '/auth/login', { body: { email, password: 'Abcd1234' } });
  assert.equal(r2.status, 401);
});

test('Gia đình: chuyên gia gọi /household => 403; người khác không sửa được thành viên nhà mình', async () => {
  assert.equal((await call('GET', '/household', { token: tokens.lan })).status, 403);
  const r = await call('PUT', `/household/members/${ids.kid}`, { token: tokens.hung, body: KID });
  assert.equal(r.status, 404);
});

test('Gia đình: trang quản trị không liệt kê thành viên phụ thuộc', async () => {
  const r = await call('GET', '/admin/users?q=Khôi', { token: tokens.admin });
  assert.equal(r.status, 200);
  const list = r.data.items ?? r.data;
  assert.ok(!list.some((u) => u.id === ids.kid));
});

test('actAs: chủ nhà xem & ghi nhật ký của con; nhật ký chủ nhà không đổi', async () => {
  const date = '2026-03-10';
  const pho = (await call('GET', '/foods?q=pho%20bo', { token: tokens.me })).data.items[0];
  const add = await call('POST', '/diary', { token: tokens.me, actAs: ids.kid, body: { date, mealType: 'BREAKFAST', foodId: pho.id, quantity: 0.5, unit: 'SERVING' } });
  assert.equal(add.status, 201);
  const kidDay = await call('GET', `/diary?date=${date}`, { token: tokens.me, actAs: ids.kid });
  assert.equal(kidDay.status, 200);
  assert.ok(kidDay.data.totals.kcal > 0);
  assert.ok(kidDay.data.target.calories < 1900, 'hạn mức của con, không phải của mẹ');
  const myDay = await call('GET', `/diary?date=${date}`, { token: tokens.me });
  assert.equal(myDay.data.totals.kcal, 0);
  // hồ sơ của con sửa được qua ủy quyền, chấp nhận tuổi < 10
  const prof = await call('GET', '/profile', { token: tokens.me, actAs: ids.kid });
  const upd = await call('PUT', '/profile/body', { token: tokens.me, actAs: ids.kid, body: { ...prof.data.body, weightKg: 21.5 } });
  assert.equal(upd.status, 200);
});

test('actAs: người khác dùng id con => 403; ủy quyền sang tài khoản thường => 403', async () => {
  const r = await call('GET', '/diary?date=2026-03-10', { token: tokens.hung, actAs: ids.kid });
  assert.equal(r.status, 403);
  const hungId = q.get("SELECT id FROM users WHERE email = 'hung@vinutri.vn'").id;
  const r2 = await call('GET', '/profile', { token: tokens.me, actAs: hungId });
  assert.equal(r2.status, 403);
  const r3 = await call('GET', '/profile', { token: tokens.me, actAs: 'abc' });
  assert.equal(r3.status, 400);
});

test('actAs: bỏ qua header ở /foods và /auth (luôn là tài khoản thật)', async () => {
  const foods = await call('GET', '/foods?q=com', { token: tokens.me, actAs: ids.kid });
  assert.equal(foods.status, 200);
  const me = await call('GET', '/auth/me', { token: tokens.me, actAs: ids.kid });
  assert.equal(me.data.user.email, 'me@giadinh.vn');
});

test('/meta: hôm nay kèm ngày âm lịch', async () => {
  const r = await call('GET', '/meta');
  assert.match(r.data.today.iso, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(r.data.today.lunar.day >= 1 && r.data.today.lunar.day <= 30);
  assert.ok(typeof r.data.today.lunar.label === 'string');
});

test('Gia đình: xóa thành viên xóa luôn nhật ký của họ', async () => {
  const tmp = await call('POST', '/household/members', { token: tokens.me, body: { ...KID, fullName: 'Bé Tạm', relation: 'Cháu' } });
  const pho = (await call('GET', '/foods?q=pho%20bo', { token: tokens.me })).data.items[0];
  await call('POST', '/diary', { token: tokens.me, actAs: tmp.data.id, body: { date: '2026-03-11', mealType: 'LUNCH', foodId: pho.id, quantity: 1, unit: 'SERVING' } });
  assert.equal(q.get('SELECT COUNT(*) AS n FROM diary_entries WHERE user_id = ?', tmp.data.id).n, 1);
  const del = await call('DELETE', `/household/members/${tmp.data.id}`, { token: tokens.me });
  assert.equal(del.status, 204);
  assert.equal(q.get('SELECT COUNT(*) AS n FROM diary_entries WHERE user_id = ?', tmp.data.id).n, 0);
  assert.equal(q.get('SELECT COUNT(*) AS n FROM users WHERE id = ?', tmp.data.id).n, 0);
});

test('actAs: món riêng của người quản lý ghi được cho thành viên', async () => {
  const mine = await call('POST', '/foods', { token: tokens.me, body: { name: 'Canh chua cá lóc mẹ nấu', category: 'Món ăn', servingG: 300, servingLabel: '1 tô', nutrients: { kcal: 45, protein: 5, carbs: 4, fat: 1 } } });
  assert.equal(mine.status, 201);
  const add = await call('POST', '/diary', { token: tokens.me, actAs: ids.kid, body: { date: '2026-03-12', mealType: 'DINNER', foodId: mine.data.id, quantity: 1, unit: 'SERVING' } });
  assert.equal(add.status, 201);
  // người ngoài vẫn không thấy
  const other = await call('GET', `/foods/${mine.data.id}`, { token: tokens.hung });
  assert.equal(other.status, 404);
});

// ---------- Ghi cả mâm (chia theo nhu cầu) ----------
const sum = (arr) => arr.reduce((s, x) => s + x, 0);

async function trayDishes() {
  const rice = q.get("SELECT id FROM foods WHERE code = 'com_trang'").id;
  const shrimp = q.get("SELECT id, name FROM foods WHERE kind = 'DISH' AND purine = 'HIGH' AND id IN (SELECT food_id FROM recipes WHERE role = 'PROTEIN') LIMIT 1");
  const veg = q.get("SELECT id FROM foods WHERE code = 'rau_muong_xao_toi'")?.id ?? q.get("SELECT food_id AS id FROM recipes WHERE role = 'VEG' LIMIT 1").id;
  return { rice, shrimp, veg };
}

test('Mâm: xem trước chia theo nhu cầu; người bị gút không được chia món giàu purin (kèm lý do)', async () => {
  const { rice, shrimp, veg } = await trayDishes();
  const me = q.get("SELECT id FROM users WHERE email = 'me@giadinh.vn'").id;
  const body = { date: '2026-03-12', mealType: 'DINNER', memberIds: [me, ids.kid, ids.grandpa], dishes: [{ foodId: rice, totalGrams: 600 }, { foodId: shrimp.id, totalGrams: 400 }, { foodId: veg, totalGrams: 300 }] };
  const r = await call('POST', '/household/meals/preview', { token: tokens.me, body });
  assert.equal(r.status, 200);
  const shares = (foodId) => r.data.shares.filter((s) => s.foodId === foodId);
  for (const d of body.dishes) assert.equal(sum(shares(d.foodId).map((s) => s.grams)), d.totalGrams, `tổng món ${d.foodId}`);
  assert.ok(!shares(shrimp.id).some((s) => s.memberId === ids.grandpa && s.grams > 0), 'ông không có phần tôm');
  assert.ok(r.data.notes.some((n) => n.includes('Lê Văn Phúc') && n.includes(shrimp.name)), r.data.notes.join(' | '));
  // cơm: chia tỉ lệ theo mục tiêu năng lượng bữa tối của từng người
  const pm = Object.fromEntries(r.data.perMember.map((p) => [p.memberId, p]));
  const riceOf = (id) => shares(rice).find((s) => s.memberId === id).grams;
  const expected = pm[me].mealTargetKcal / pm[ids.kid].mealTargetKcal;
  assert.ok(Math.abs(riceOf(me) / riceOf(ids.kid) - expected) / expected < 0.06);
});

test('Mâm: phần chỉnh tay (pins) giữ nguyên, phần còn lại chia cho người khác; ăn nhiều (1.25) được phần lớn hơn', async () => {
  const { rice, veg } = await trayDishes();
  const me = q.get("SELECT id FROM users WHERE email = 'me@giadinh.vn'").id;
  const base = { date: '2026-03-12', mealType: 'DINNER', memberIds: [me, ids.kid, ids.grandpa], dishes: [{ foodId: rice, totalGrams: 600 }, { foodId: veg, totalGrams: 300 }] };
  const pinned = await call('POST', '/household/meals/preview', { token: tokens.me, body: { ...base, pins: [{ memberId: ids.kid, foodId: rice, grams: 75 }] } });
  assert.equal(pinned.status, 200);
  const riceShares = pinned.data.shares.filter((s) => s.foodId === rice);
  assert.equal(riceShares.find((s) => s.memberId === ids.kid).grams, 75);
  assert.equal(sum(riceShares.map((s) => s.grams)), 600);
  const normal = await call('POST', '/household/meals/preview', { token: tokens.me, body: base });
  const hungry = await call('POST', '/household/meals/preview', { token: tokens.me, body: { ...base, appetite: { [ids.grandpa]: 1.25 } } });
  const gp = (d) => d.shares.find((s) => s.memberId === ids.grandpa && s.foodId === rice).grams;
  assert.ok(gp(hungry.data) > gp(normal.data));
  const tooMuch = await call('POST', '/household/meals/preview', { token: tokens.me, body: { ...base, pins: [{ memberId: ids.kid, foodId: rice, grams: 700 }] } });
  assert.equal(tooMuch.status, 400);
  const stranger = await call('POST', '/household/meals/preview', { token: tokens.me, body: { ...base, memberIds: [me, 1] } });
  assert.equal(stranger.status, 404);
});

test('Mâm: ghi vào nhật ký từng người (nguồn FAMILY_MEAL); xóa mâm xóa hết các phần', async () => {
  const { rice, veg } = await trayDishes();
  const me = q.get("SELECT id FROM users WHERE email = 'me@giadinh.vn'").id;
  const date = '2026-03-13';
  const body = { date, mealType: 'DINNER', memberIds: [me, ids.kid, ids.grandpa], dishes: [{ foodId: rice, totalGrams: 500 }, { foodId: veg, totalGrams: 300 }] };
  const r = await call('POST', '/household/meals', { token: tokens.me, body });
  assert.equal(r.status, 201);
  for (const id of [me, ids.kid, ids.grandpa]) {
    const day = await call('GET', `/diary?date=${date}`, { token: tokens.me, actAs: id });
    const dinner = day.data.meals.DINNER ?? day.data.meals.find?.((m) => m.mealType === 'DINNER')?.entries;
    const entries = Array.isArray(dinner) ? dinner : dinner.entries;
    assert.equal(entries.length, 2, `thành viên ${id}`);
    assert.ok(entries.every((e) => e.source === 'FAMILY_MEAL'));
  }
  const list = await call('GET', `/household/meals?date=${date}`, { token: tokens.me });
  assert.equal(list.data.length, 1);
  assert.equal(list.data[0].dishes.length, 2);
  const del = await call('DELETE', `/household/meals/${r.data.id}`, { token: tokens.me });
  assert.equal(del.status, 204);
  assert.equal(q.get("SELECT COUNT(*) AS n FROM diary_entries WHERE log_date = ? AND source = 'FAMILY_MEAL'", date).n, 0);
});

// ---------- Thực đơn gia đình ----------
test('Thực đơn gia đình: 3 ngày, bữa tối là mâm chung có ngày âm lịch; đi chợ chung; ghi mâm theo thực đơn', async () => {
  const gen = await call('POST', '/household/plans/generate', { token: tokens.me, body: { startDate: '2026-03-01', days: 3 } });
  assert.equal(gen.status, 201);
  const plan = gen.data;
  assert.equal(plan.days.length, 3);
  assert.equal(plan.members.length, 3);
  const ram = plan.days.find((d) => d.date === '2026-03-03');
  assert.equal(ram.lunar.day, 15);
  assert.deepEqual(ram.vegetarianMemberIds, [ids.grandpa]);
  const dinner = plan.days[0].meals.find((m) => m.mealType === 'DINNER');
  assert.equal(dinner.shared, true);
  assert.ok(dinner.dishes.length >= 3);
  assert.ok(dinner.dishes.every((d) => d.totalGrams === sum(d.shares.map((s) => s.grams))));
  assert.equal(dinner.dishes.filter((d) => d.slot === 'STAPLE').length, 1, 'mâm có đúng một nồi cơm');
  assert.ok(dinner.dishes.every((d) => ['STAPLE', 'PROTEIN', 'VEG', 'SOUP', 'OTHER'].includes(d.slot)));
  assert.ok(plan.days[0].totals.every((t) => t.kcal > 0 && t.pct > 70 && t.pct < 130), JSON.stringify(plan.days[0].totals));
  const list = await call('GET', '/household/plans', { token: tokens.me });
  assert.ok(list.data.some((p) => p.id === plan.id));
  const groc = await call('GET', `/household/plans/${plan.id}/grocery`, { token: tokens.me });
  assert.equal(groc.status, 200);
  assert.ok(groc.data.items.length > 5 && groc.data.totalPriceVnd > 0);
  const log = await call('POST', `/household/plans/${plan.id}/log`, { token: tokens.me, body: { date: '2026-03-01', mealType: 'DINNER' } });
  assert.equal(log.status, 201);
  const kidDinner = q.get("SELECT COUNT(*) AS n FROM diary_entries WHERE user_id = ? AND log_date = '2026-03-01' AND meal_type = 'DINNER' AND source = 'FAMILY_MEAL'", ids.kid).n;
  assert.equal(kidDinner, dinner.dishes.filter((d) => d.shares.some((s) => s.memberId === ids.kid)).length + dinner.extras.filter((e) => e.memberId === ids.kid).length);
  assert.equal((await call('GET', `/household/plans/${plan.id}`, { token: tokens.hung })).status, 403);
});

test('Seed: nhà chị Minh Anh có 4 người, 14 mâm tối đã ghi, tối ăn tôm thì ông (gút) không có phần tôm, có thực đơn 14 ngày', async () => {
  const demo = (await call('POST', '/auth/login', { body: { email: 'demo@vinutri.vn', password: 'Demo@1234' } })).data.token;
  const h = await call('GET', '/household', { token: demo });
  assert.equal(h.data.members.length, 4);
  const grandpa = h.data.members.find((m) => m.relation === 'Bố chồng');
  assert.deepEqual(grandpa.conditions.sort(), ['DIABETES', 'GOUT']);
  const hid = h.data.household.id;
  assert.equal(q.get("SELECT COUNT(*) AS n FROM family_meals WHERE household_id = ? AND meal_type = 'DINNER'", hid).n, 14);
  const shrimp = q.get("SELECT id FROM foods WHERE code = 'tom_rang'").id;
  assert.ok(q.get('SELECT COUNT(*) AS n FROM diary_entries WHERE food_id = ? AND family_meal_id IS NOT NULL', shrimp).n >= 2, 'cả nhà có ăn tôm');
  assert.equal(q.get('SELECT COUNT(*) AS n FROM diary_entries WHERE food_id = ? AND user_id = ?', shrimp, grandpa.id).n, 0);
  const plans = await call('GET', '/household/plans', { token: demo });
  assert.equal(plans.data.length, 1);
  const plan = await call('GET', `/household/plans/${plans.data[0].id}`, { token: demo });
  assert.equal(plan.data.days.length, 14);
});

test('Gia đình: thêm được trẻ 2–5 tuổi theo cân nặng chuẩn WHO (12–18 kg)', async () => {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()).split('-');
  for (const [age, weightKg, heightCm] of [[2, 12.5, 87], [3, 14.3, 96], [5, 18.3, 110]]) {
    const birthDate = `${Number(y) - age}-${m}-${d}`;
    const r = await call('POST', '/household/members', { token: tokens.me, body: { ...KID, fullName: `Bé ${age} tuổi`, relation: 'Cháu', birthDate, weightKg, heightCm } });
    assert.equal(r.status, 201, `${age} tuổi: ${JSON.stringify(r.data)}`);
    assert.ok(r.data.targetKcal > 700 && r.data.targetKcal < 1600, `${age} tuổi: ${r.data.targetKcal} kcal`);
    await call('DELETE', `/household/members/${r.data.id}`, { token: tokens.me });
  }
  // người lớn vẫn bị chặn cân nặng phi lý
  const bad = await call('POST', '/household/members', { token: tokens.me, body: { ...GRANDPA, weightKg: 9 } });
  assert.equal(bad.status, 400);
});

test('Gia đình: sửa tên/quan hệ thành viên không làm mất mục tiêu đã đặt (cân mục tiêu, tốc độ, ngân sách, % mỡ)', async () => {
  const prof = await call('GET', '/profile', { token: tokens.me, actAs: ids.grandpa });
  await call('PUT', '/profile/goal', { token: tokens.me, actAs: ids.grandpa, body: { ...prof.data.goal, goalType: 'LOSE_WEIGHT', targetWeightKg: 62, weeklyRateKg: 0.25, dailyBudgetVnd: 90000 } });
  await call('PUT', '/profile/body', { token: tokens.me, actAs: ids.grandpa, body: { ...prof.data.body, bodyFatPct: 24 } });
  const h = await call('GET', '/household', { token: tokens.me });
  const gp = h.data.members.find((x) => x.id === ids.grandpa);
  // form chỉ gửi những trường nó có
  const r = await call('PUT', `/household/members/${ids.grandpa}`, { token: tokens.me, body: { ...gp, fullName: 'Lê Văn Phúc', relation: 'Bố chồng' } });
  assert.equal(r.status, 200);
  const after = await call('GET', '/profile', { token: tokens.me, actAs: ids.grandpa });
  assert.equal(after.data.goal.targetWeightKg, 62);
  assert.equal(after.data.goal.weeklyRateKg, 0.25);
  assert.equal(after.data.goal.dailyBudgetVnd, 90000);
  assert.equal(after.data.body.bodyFatPct, 24);
  assert.equal(after.data.goal.vegetarianDays, 'TWO');
});

test('Thực đơn gia đình: ghi cùng một mâm hai lần bị từ chối (409); hoàn tác rồi ghi lại được', async () => {
  const gen = await call('POST', '/household/plans/generate', { token: tokens.me, body: { startDate: '2026-04-01', days: 1 } });
  const first = await call('POST', `/household/plans/${gen.data.id}/log`, { token: tokens.me, body: { date: '2026-04-01', mealType: 'DINNER' } });
  assert.equal(first.status, 201);
  const again = await call('POST', `/household/plans/${gen.data.id}/log`, { token: tokens.me, body: { date: '2026-04-01', mealType: 'DINNER' } });
  assert.equal(again.status, 409);
  const logged = await call('GET', '/household/meals?date=2026-04-01', { token: tokens.me });
  assert.equal(logged.data.length, 1);
  assert.equal(logged.data[0].familyPlanId, gen.data.id);
  assert.equal((await call('DELETE', `/household/meals/${first.data.id}`, { token: tokens.me })).status, 204);
  assert.equal((await call('POST', `/household/plans/${gen.data.id}/log`, { token: tokens.me, body: { date: '2026-04-01', mealType: 'DINNER' } })).status, 201);
});
