import { config } from '../config.js';

/**
 * Header bảo mật cho mọi phản hồi. CSP chỉ cho tải tài nguyên từ chính máy chủ;
 * ảnh cho phép https (ảnh sản phẩm Open Food Facts) và blob/data (ảnh chụp trước khi gửi nhận diện).
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export function securityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', CSP);
  if (config.isProduction) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
}

/**
 * CORS cho app di động (Capacitor chạy giao diện ở https://localhost) và các nguồn khai báo trong CORS_ORIGINS.
 * Dùng token Bearer nên không cần cookie / credentials.
 */
export function cors(req, res, next) {
  const origin = req.headers.origin;
  const allowed = origin && config.corsOrigins.includes(origin);
  if (allowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Retry-After');
  }
  if (req.method === 'OPTIONS') {
    if (allowed) {
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Acting-As');
      res.setHeader('Access-Control-Max-Age', '600');
    }
    return res.status(204).end();
  }
  next();
}

/**
 * Giới hạn tần suất trong bộ nhớ (một tiến trình Node). Quá giới hạn => 429 + Retry-After.
 * onlyFailures: chỉ đếm yêu cầu thất bại (đăng nhập đúng không bị tính).
 */
export function rateLimit({ windowMs, max, key, message, onlyFailures = false }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    if (hits.size > 5000) for (const [k, h] of hits) if (h.reset <= now) hits.delete(k);
    const k = key(req);
    let h = hits.get(k);
    if (!h || h.reset <= now) {
      h = { count: 0, reset: now + windowMs };
      hits.set(k, h);
    }
    if (h.count >= max) {
      res.setHeader('Retry-After', String(Math.ceil((h.reset - now) / 1000)));
      return res.status(429).json({ error: message, code: 'TOO_MANY_REQUESTS' });
    }
    h.count += 1;
    if (onlyFailures) {
      res.on('finish', () => {
        if (res.statusCode < 400) h.count = Math.max(0, h.count - 1);
      });
    }
    next();
  };
}

const ip = (req) => req.ip || req.socket.remoteAddress || 'unknown';
const emailOf = (req) => String(req.body?.email || '').trim().toLowerCase();

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: config.rateLimit.loginPerEmail,
  key: (req) => `${ip(req)}|${emailOf(req)}`,
  message: 'Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.',
  onlyFailures: true,
});

export const loginIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: config.rateLimit.loginPerIp,
  key: ip,
  message: 'Quá nhiều lần đăng nhập từ mạng này. Vui lòng thử lại sau ít phút.',
  onlyFailures: true,
});

export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: config.rateLimit.registerPerIp,
  key: ip,
  message: 'Quá nhiều tài khoản được tạo từ mạng này. Vui lòng thử lại sau.',
});

/** Ghi log truy cập API ở production (bỏ qua health check). */
export function accessLog(req, res, next) {
  if (!config.isProduction || !req.path.startsWith('/api') || req.path === '/api/health') return next();
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(`${new Date().toISOString()} ${req.method} ${req.path} ${res.statusCode} ${ms.toFixed(0)}ms`);
  });
  next();
}
