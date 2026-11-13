import { Dependent } from '../domain/User.js';
import { UserRepository } from '../repositories/userRepository.js';
import { badRequest, forbidden } from '../utils/common.js';

/**
 * ỦY QUYỀN GIÁM HỘ (delegated / proxy access)
 * Người quản lý gia đình gửi header `X-Acting-As: <id thành viên>` để xem/ghi dữ liệu của thành viên
 * phụ thuộc (ông bà, trẻ nhỏ) bằng chính các API cá nhân sẵn có. Mô hình giống Google Family Link
 * (tài khoản được giám sát) hay cổng bệnh nhân MyChart (proxy access).
 *
 * Quy tắc:
 *  - Chỉ áp cho nhóm API dữ liệu cá nhân (ACTABLE_PREFIXES). Thực phẩm, tài khoản, gia đình, tư vấn
 *    chuyên gia luôn chạy dưới tài khoản thật.
 *  - Thành viên phải là Dependent có managedBy = id người đang đăng nhập, ngược lại 403.
 *  - Khi hợp lệ: req.actor = người đăng nhập, req.user = thành viên.
 */
export const ACTABLE_PREFIXES = ['/profile', '/diary', '/water', '/alerts', '/workouts', '/measurements', '/progress', '/meal-plans', '/suggestions', '/reports', '/health'];

export function actAs(req, _res, next) {
  const raw = req.get('x-acting-as');
  if (!raw || !req.user) return next();
  if (!ACTABLE_PREFIXES.some((p) => req.path === p || req.path.startsWith(`${p}/`))) return next();
  if (!/^\d+$/.test(String(raw).trim())) return next(badRequest('X-Acting-As không hợp lệ'));
  const id = Number(raw);
  if (id === req.user.id) return next();
  const member = UserRepository.findById(id);
  if (!(member instanceof Dependent) || !member.isManagedBy(req.user)) return next(forbidden('Bạn không có quyền xem hồ sơ này'));
  req.actor = req.user;
  req.user = member;
  next();
}
