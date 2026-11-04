// Kiểm thử dữ liệu demo tự "trôi" theo ngày hiện tại
import { test, before } from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:';
process.env.GEMINI_API_KEY = '';

const { getDb, q } = await import('../src/db/database.js');
const { seedIfEmpty } = await import('../src/db/seed.js');
const { DemoClock } = await import('../src/db/demoClock.js');
const { AuthService } = await import('../src/services/authService.js');
const { DiaryService } = await import('../src/services/diaryService.js');
const { FoodRepository } = await import('../src/repositories/foodRepository.js');
const { addDays, todayISO } = await import('../src/utils/common.js');

const today = todayISO();
const countDiary = (email, date) =>
  q.get('SELECT COUNT(*) AS n FROM diary_entries d JOIN users u ON u.id = d.user_id WHERE u.email = ? AND d.log_date = ?', email, date).n;

before(async () => {
  getDb();
  await seedIfEmpty();
});

test('demoClock: seed đặt mốc = hôm nay', () => {
  assert.equal(DemoClock.anchor(), today);
});

test('demoClock: không chạm người dùng không phải demo', () => {
  const { user } = AuthService.register({ email: 'khach@example.com', password: 'Khach1234', fullName: 'Khách Thật' });
  const pho = FoodRepository.findByCode('pho_bo');
  DiaryService.addMany(user, { date: today, mealType: 'LUNCH', items: [{ foodId: pho.id, grams: 500 }] });
  // chạy ở test kế tiếp; ở đây chỉ chuẩn bị
  assert.equal(countDiary('khach@example.com', today), 1);
});

test('demoClock: rollForward(today+3) dời nhật ký "hôm nay" của demo sang today+3', () => {
  const before = countDiary('demo@vinutri.vn', today);
  assert.ok(before > 0, 'demo phải có nhật ký hôm nay');
  const later = addDays(today, 3);
  assert.equal(DemoClock.rollForward(later), 3);
  assert.equal(countDiary('demo@vinutri.vn', later), before);
  assert.equal(DemoClock.anchor(), later);
  // người dùng thật giữ nguyên ngày
  assert.equal(countDiary('khach@example.com', today), 1);
  assert.equal(countDiary('khach@example.com', later), 0);
});

test('demoClock: gọi lại cùng ngày trả về 0', () => {
  assert.equal(DemoClock.rollForward(addDays(today, 3)), 0);
});

test('demoClock: CSDL cũ chưa có mốc => suy ra từ ngày nhật ký demo mới nhất', () => {
  const current = DemoClock.anchor();
  q.run("DELETE FROM app_meta WHERE key = 'demo_anchor_date'");
  assert.equal(DemoClock.anchor(), null);
  DemoClock.ensureAnchor();
  assert.equal(DemoClock.anchor(), current);
});

test('demoClock: bảng có UNIQUE theo ngày (cảnh báo, chỉ số sức khỏe) dời được không lỗi', () => {
  const metricsBefore = q.get('SELECT COUNT(*) AS n FROM health_metrics').n;
  assert.equal(DemoClock.rollForward(addDays(today, 4)), 1);
  assert.equal(q.get('SELECT COUNT(*) AS n FROM health_metrics').n, metricsBefore);
  const maxMetric = q.get('SELECT MAX(metric_date) AS d FROM health_metrics').d;
  assert.ok(maxMetric >= addDays(today, 4) || maxMetric === null);
});
