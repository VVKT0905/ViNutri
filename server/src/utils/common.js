// ===== Lỗi nghiệp vụ =====
export class AppError extends Error {
  constructor(status, message, code = 'APP_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export const badRequest = (msg, code = 'BAD_REQUEST') => new AppError(400, msg, code);
export const unauthorized = (msg = 'Vui lòng đăng nhập') => new AppError(401, msg, 'UNAUTHORIZED');
export const forbidden = (msg = 'Bạn không có quyền thực hiện thao tác này') => new AppError(403, msg, 'FORBIDDEN');
export const notFound = (msg = 'Không tìm thấy dữ liệu') => new AppError(404, msg, 'NOT_FOUND');
export const conflict = (msg) => new AppError(409, msg, 'CONFLICT');

// ===== Ngày giờ (theo múi giờ Việt Nam, không phụ thuộc múi giờ server) =====
export const APP_TIMEZONE = 'Asia/Ho_Chi_Minh';
const dateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: APP_TIMEZONE, hour: '2-digit', minute: '2-digit', hour12: false });

export function todayISO(now = new Date()) {
  return dateFmt.format(now);
}
export function nowTimeHM(now = new Date()) {
  return timeFmt.format(now);
}
export function isISODate(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
}
export function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function daysBetween(fromIso, toIso) {
  return Math.round((Date.parse(toIso + 'T00:00:00Z') - Date.parse(fromIso + 'T00:00:00Z')) / 86400000);
}
export function dateRange(fromIso, toIso) {
  const out = [];
  for (let d = fromIso; d <= toIso; d = addDays(d, 1)) out.push(d);
  return out;
}

// ===== Văn bản tiếng Việt =====
export function normalizeText(s = '') {
  return String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Độ giống nhau giữa 2 chuỗi (0..1) dựa trên trùng từ, ưu tiên khi chuỗi này chứa chuỗi kia. */
export function textSimilarity(a, b) {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ta = new Set(na.split(' '));
  const tb = new Set(nb.split(' '));
  let common = 0;
  for (const t of ta) if (tb.has(t)) common++;
  const jaccard = common / (ta.size + tb.size - common);
  const contains = nb.includes(na) || na.includes(nb) ? 0.25 : 0;
  // Độ bao phủ: tỷ lệ từ của chuỗi ngắn hơn có trong chuỗi dài hơn (tên CSDL thường kèm mô tả "(sống)", "/ cốt lết"...)
  const coverage = common / Math.min(ta.size, tb.size);
  return Math.min(1, Math.max(jaccard + contains, 0.85 * coverage));
}

export const round = (v, d = 1) => {
  const f = 10 ** d;
  return Math.round((Number(v) || 0) * f) / f;
};
export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

/** Bộ sinh số ngẫu nhiên có hạt giống (mulberry32) - để thực đơn tái lập được. */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function parseJSON(text, fallback) {
  try {
    return text ? JSON.parse(text) : fallback;
  } catch {
    return fallback;
  }
}

// ===== Kiểm tra dữ liệu đầu vào =====
export const check = {
  number(value, name, { min = -Infinity, max = Infinity, optional = false } = {}) {
    if (optional && (value === undefined || value === null || value === '')) return null;
    const n = Number(value);
    if (!Number.isFinite(n) || n < min || n > max) throw badRequest(`${name} không hợp lệ (${min} – ${max})`);
    return n;
  },
  oneOf(value, name, allowed, { optional = false, fallback } = {}) {
    if (optional && (value === undefined || value === null || value === '')) return fallback ?? null;
    if (!allowed.includes(value)) throw badRequest(`${name} không hợp lệ`);
    return value;
  },
  string(value, name, { min = 1, max = 500, optional = false } = {}) {
    if (optional && (value === undefined || value === null || value === '')) return null;
    const s = typeof value === 'string' ? value.trim() : '';
    if (s.length < min || s.length > max) throw badRequest(`${name} phải có ${min}–${max} ký tự`);
    return s;
  },
  date(value, name = 'Ngày', { optional = false } = {}) {
    if (optional && !value) return null;
    if (!isISODate(value)) throw badRequest(`${name} không hợp lệ (YYYY-MM-DD)`);
    return value;
  },
  time(value, name = 'Giờ') {
    if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw badRequest(`${name} không hợp lệ (HH:MM)`);
    return value;
  },
};
