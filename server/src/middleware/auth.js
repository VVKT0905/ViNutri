import { AuthService } from '../services/authService.js';
import { AppError, forbidden, unauthorized } from '../utils/common.js';

/** Xác thực JWT ở header Authorization: Bearer <token>. */
export function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(unauthorized());
  try {
    req.user = AuthService.authenticate(token);
    next();
  } catch (err) {
    next(err);
  }
}

/** Phân quyền theo vai trò. */
export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (!req.user.hasRole(...roles)) return next(forbidden());
    next();
  };
}

/** Chuyên gia phải được quản trị viên duyệt mới dùng cổng chuyên gia. */
export function requireVerifiedExpert(req, _res, next) {
  if (req.user?.role !== 'EXPERT') return next(forbidden());
  if (!req.user.isVerified()) return next(forbidden('Hồ sơ chuyên gia đang chờ quản trị viên duyệt'));
  next();
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) return res.status(err.status).json({ error: err.message, code: err.code });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Dữ liệu JSON không hợp lệ', code: 'BAD_JSON' });
  if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Ảnh quá lớn (tối đa 6 MB)', code: 'FILE_TOO_LARGE' });
  console.error('[ViNutri] Lỗi không xử lý:', err);
  res.status(500).json({ error: 'Lỗi hệ thống, vui lòng thử lại', code: 'INTERNAL' });
}
