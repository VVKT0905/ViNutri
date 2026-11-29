// Kiểm thử các tính năng vận hành thật: giới hạn đăng nhập, header bảo mật, CORS cho app di động,
// thu hồi phiên, xóa tài khoản, sao lưu CSDL, trang công khai (quyền riêng tư, yêu cầu xóa tài khoản).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.GEMINI_API_KEY = '';
process.env.CORS_ORIGINS = 'https://localhost,capacitor://localhost';

let server;
let root;
let base;

async function call(method, p, { token, body, headers = {} } = {}) {
  const res = await fetch(root + p, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const type = res.headers.get('content-type') || '';
  const data = type.includes('json') ? await res.json() : await res.text();
  return { status: res.status, data, headers: res.headers };
}
const register = (email, extra = {}) => call('POST', '/api/auth/register', { body: { email, password: 'Matkhau123', fullName: 'Người Thử', ...extra } });

before(async () => {
  const { getDb } = await import('../src/db/database.js');
  const { seedIfEmpty } = await import('../src/db/seed.js');
  const { createApp } = await import('../src/app.js');
  getDb();
  await seedIfEmpty();
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  root = `http://127.0.0.1:${server.address().port}`;
  base = `${root}/api`;
});
after(() => server?.close());

test('đăng nhập sai liên tục bị chặn tạm thời (429), email khác không bị ảnh hưởng', async () => {
  for (let i = 0; i < 10; i++) {
    const r = await call('POST', '/api/auth/login', { body: { email: 'nan-nhan@vinutri.vn', password: 'sai' + i } });
    assert.equal(r.status, 401, `lần ${i + 1}`);
  }
  const blocked = await call('POST', '/api/auth/login', { body: { email: 'nan-nhan@vinutri.vn', password: 'sai-nua' } });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.data.code, 'TOO_MANY_REQUESTS');
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
  const other = await call('POST', '/api/auth/login', { body: { email: 'hung@vinutri.vn', password: 'Demo@1234' } });
  assert.equal(other.status, 200);
});

test('header bảo mật có trên mọi phản hồi', async () => {
  const r = await call('GET', '/api/health');
  assert.equal(r.headers.get('x-frame-options'), 'DENY');
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.match(r.headers.get('content-security-policy') || '', /default-src 'self'/);
  assert.match(r.headers.get('permissions-policy') || '', /camera=\(self\)/);
});

test('CORS: app di động (https://localhost) được phép, nguồn lạ thì không', async () => {
  const ok = await call('OPTIONS', '/api/auth/login', { headers: { Origin: 'https://localhost', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,authorization,x-acting-as' } });
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get('access-control-allow-origin'), 'https://localhost');
  assert.match(ok.headers.get('access-control-allow-headers') || '', /x-acting-as/i);
  const evil = await call('OPTIONS', '/api/auth/login', { headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' } });
  assert.equal(evil.headers.get('access-control-allow-origin'), null);
});

test('đổi mật khẩu: token cũ mất hiệu lực, token mới dùng được', async () => {
  const reg = await register('doi-mk@example.com');
  assert.equal(reg.status, 201);
  const oldToken = reg.data.token;
  const ch = await call('POST', '/api/auth/change-password', { token: oldToken, body: { currentPassword: 'Matkhau123', newPassword: 'Matkhau456' } });
  assert.equal(ch.status, 200);
  assert.ok(ch.data.token, 'trả về token mới');
  assert.equal((await call('GET', '/api/auth/me', { token: oldToken })).status, 401);
  assert.equal((await call('GET', '/api/auth/me', { token: ch.data.token })).status, 200);
  const login = await call('POST', '/api/auth/login', { body: { email: 'doi-mk@example.com', password: 'Matkhau456' } });
  assert.equal(login.status, 200);
});

test('đăng xuất khỏi mọi thiết bị: mọi token đang có bị thu hồi', async () => {
  const reg = await register('dang-xuat@example.com');
  const second = await call('POST', '/api/auth/login', { body: { email: 'dang-xuat@example.com', password: 'Matkhau123' } });
  const out = await call('POST', '/api/auth/logout-all', { token: reg.data.token });
  assert.equal(out.status, 200);
  assert.equal((await call('GET', '/api/auth/me', { token: reg.data.token })).status, 401);
  assert.equal((await call('GET', '/api/auth/me', { token: second.data.token })).status, 401);
});

test('xóa tài khoản: cần đúng mật khẩu; xóa luôn hồ sơ, nhật ký và thành viên gia đình', async () => {
  const reg = await register('xoa@example.com');
  const token = reg.data.token;
  await call('PUT', '/api/profile/body', { token, body: { gender: 'FEMALE', birthDate: '1990-01-01', heightCm: 160, weightKg: 55, activityLevel: 'LIGHT' } });
  const member = await call('POST', '/api/household/members', { token, body: { fullName: 'Bé Na', relation: 'Con', gender: 'FEMALE', birthDate: '2019-05-01', heightCm: 110, weightKg: 19, activityLevel: 'MODERATE', goalType: 'MAINTAIN', dietType: 'NORMAL' } });
  assert.equal(member.status, 201);
  const wrong = await call('DELETE', '/api/auth/me', { token, body: { password: 'sai-mat-khau1' } });
  assert.equal(wrong.status, 400);
  const del = await call('DELETE', '/api/auth/me', { token, body: { password: 'Matkhau123' } });
  assert.equal(del.status, 200);
  assert.equal((await call('POST', '/api/auth/login', { body: { email: 'xoa@example.com', password: 'Matkhau123' } })).status, 401);
  const { getDb } = await import('../src/db/database.js');
  const left = getDb().prepare("SELECT COUNT(*) AS n FROM users WHERE email = 'xoa@example.com' OR full_name = 'Bé Na'").get();
  assert.equal(left.n, 0);
});

test('tài khoản demo không đổi mật khẩu, không xóa, không đăng xuất hàng loạt được', async () => {
  const login = await call('POST', '/api/auth/login', { body: { email: 'demo@vinutri.vn', password: 'Demo@1234' } });
  const token = login.data.token;
  assert.equal((await call('DELETE', '/api/auth/me', { token, body: { password: 'Demo@1234' } })).status, 403);
  assert.equal((await call('POST', '/api/auth/change-password', { token, body: { currentPassword: 'Demo@1234', newPassword: 'Khac12345' } })).status, 403);
  assert.equal((await call('POST', '/api/auth/logout-all', { token })).status, 403);
  assert.equal((await call('GET', '/api/auth/me', { token })).status, 200);
});

test('sao lưu CSDL: tạo bản sao đọc được và chỉ giữ số bản quy định', async () => {
  const { BackupService } = await import('../src/services/backupService.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vinutri-bk-'));
  for (let i = 1; i <= 3; i++) fs.writeFileSync(path.join(dir, `vinutri-2026-01-0${i}.db`), 'cu');
  const file = BackupService.run({ dir, keep: 2, now: new Date('2026-02-01T03:00:00Z') });
  assert.ok(fs.existsSync(file));
  const { DatabaseSync } = await import('node:sqlite');
  const copy = new DatabaseSync(file, { readOnly: true });
  assert.ok(copy.prepare('SELECT COUNT(*) AS n FROM foods').get().n > 100);
  copy.close();
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.db')).sort();
  assert.deepEqual(files, ['vinutri-2026-01-03.db', path.basename(file)]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('trang công khai: chính sách quyền riêng tư và yêu cầu xóa tài khoản', async () => {
  const privacy = await call('GET', '/privacy');
  assert.equal(privacy.status, 200);
  assert.match(privacy.data, /Chính sách quyền riêng tư/);
  const del = await call('GET', '/account-deletion');
  assert.equal(del.status, 200);
  assert.match(del.data, /Xóa tài khoản/);
});

test('cấu hình production: từ chối khởi động với JWT_SECRET mặc định hoặc quá ngắn', async () => {
  const { assertProductionConfig } = await import('../src/config.js');
  assert.throws(() => assertProductionConfig({ isProduction: true, jwtSecret: 'vinutri-dev-secret-change-me' }), /JWT_SECRET/);
  assert.throws(() => assertProductionConfig({ isProduction: true, jwtSecret: 'ngan' }), /JWT_SECRET/);
  assert.doesNotThrow(() => assertProductionConfig({ isProduction: true, jwtSecret: 'x'.repeat(40) }));
  assert.doesNotThrow(() => assertProductionConfig({ isProduction: false, jwtSecret: 'vinutri-dev-secret-change-me' }));
});
