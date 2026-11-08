// Kiểm thử chuyển đổi dương lịch -> âm lịch Việt Nam (thuật toán Hồ Ngọc Đức, múi giờ +7)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solarToLunar, isLastLunarDay, formatLunar } from '../src/domain/LunarCalendar.js';

test('Âm lịch: mùng 1 Tết các năm 2023–2026', () => {
  for (const [iso, year] of [
    ['2023-01-22', 2023],
    ['2024-02-10', 2024],
    ['2025-01-29', 2025],
    ['2026-02-17', 2026],
  ]) {
    const l = solarToLunar(iso);
    assert.deepEqual({ day: l.day, month: l.month, year: l.year, leap: l.leap }, { day: 1, month: 1, year, leap: false }, iso);
  }
});

test('Âm lịch: tháng 6 nhuận năm Ất Tỵ 2025', () => {
  assert.deepEqual(solarToLunar('2025-06-25'), { day: 1, month: 6, year: 2025, leap: false });
  assert.deepEqual(solarToLunar('2025-07-25'), { day: 1, month: 6, year: 2025, leap: true });
});

test('Âm lịch: rằm tháng Giêng 2026 và ngày cuối năm Ất Tỵ', () => {
  assert.equal(solarToLunar('2026-03-03').day, 15);
  assert.equal(solarToLunar('2026-03-03').month, 1);
  const tatNien = solarToLunar('2026-02-16');
  assert.equal(tatNien.month, 12);
  assert.equal(tatNien.year, 2025);
  assert.equal(isLastLunarDay('2026-02-16'), true);
  assert.equal(isLastLunarDay('2026-02-15'), false);
});

test('Âm lịch: định dạng ngày âm', () => {
  assert.equal(formatLunar(solarToLunar('2026-03-03')), '15/1');
  assert.equal(formatLunar(solarToLunar('2025-07-25')), '1/6 nhuận');
});
