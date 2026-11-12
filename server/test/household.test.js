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
