export const MEALS = [
  { code: 'BREAKFAST', label: 'Bữa sáng', icon: '🌅' },
  { code: 'LUNCH', label: 'Bữa trưa', icon: '☀️' },
  { code: 'SNACK', label: 'Bữa phụ', icon: '🍎' },
  { code: 'DINNER', label: 'Bữa tối', icon: '🌙' },
];
export const mealLabel = (c) => MEALS.find((m) => m.code === c)?.label ?? c;

const tzFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
export const todayISO = () => tzFmt.format(new Date());
export const addDays = (iso, n) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const fmtDate = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');
export const fmtDay = (iso) => {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit' });
};
export const fmtDateTime = (s) => {
  if (!s) return '';
  const d = new Date(s.includes('T') ? s : s.replace(' ', 'T') + 'Z');
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())} ${p(d.getDate())}/${p(d.getMonth() + 1)}`;
};
export const fmtNum = (v, d = 0) => (v == null || Number.isNaN(v) ? '–' : Number(v).toLocaleString('vi-VN', { maximumFractionDigits: d }));
export const fmtVnd = (v) => `${fmtNum(Math.round((v || 0) / 1000) * 1000)} đ`;

export const ROLE_LABEL = { USER: 'Người dùng', EXPERT: 'Chuyên gia', ADMIN: 'Quản trị viên' };
export const SOURCE_LABEL = { SYSTEM: 'Hệ thống', USER: 'Của tôi', OPEN_FOOD_FACTS: 'Open Food Facts', AI: 'AI ước tính' };
export const ENTRY_SOURCE_LABEL = { MANUAL: 'Nhập tay', BARCODE: 'Mã vạch', AI_PHOTO: 'Ảnh AI', MEAL_PLAN: 'Thực đơn', SUGGESTION: 'Gợi ý', FAMILY_MEAL: 'Mâm gia đình' };
export const VEGETARIAN_DAYS = { NONE: 'Không ăn chay', TWO: 'Mùng 1 và rằm (15)', FOUR: 'Mùng 1, 14, rằm và cuối tháng' };
export const RELATIONS = ['Chồng', 'Vợ', 'Con', 'Bố', 'Mẹ', 'Ông', 'Bà', 'Bố chồng', 'Mẹ chồng', 'Bố vợ', 'Mẹ vợ', 'Anh', 'Chị', 'Em', 'Cháu'];
export const STATUS_LABEL = { PENDING: 'Đang chờ', ACCEPTED: 'Đang kết nối', REJECTED: 'Đã từ chối', REVOKED: 'Đã hủy', APPROVED: 'Đã duyệt', REQUESTED: 'Chờ xác nhận', CONFIRMED: 'Đã xác nhận', CANCELLED: 'Đã hủy', COMPLETED: 'Hoàn thành', ACTIVE: 'Hoạt động', LOCKED: 'Đã khóa' };
