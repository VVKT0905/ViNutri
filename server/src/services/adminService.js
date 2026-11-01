import { UserRepository } from '../repositories/userRepository.js';
import { badRequest, check, notFound } from '../utils/common.js';

export const AdminService = {
  stats() {
    return UserRepository.stats();
  },

  listUsers({ role, q } = {}) {
    return UserRepository.list({ role: role ? check.oneOf(role, 'Vai trò', ['USER', 'EXPERT', 'ADMIN']) : null, q: String(q || '').slice(0, 80) });
  },

  setLocked(admin, userId, locked) {
    const user = UserRepository.findById(Number(userId));
    if (!user) throw notFound('Không tìm thấy tài khoản');
    if (user.id === admin.id) throw badRequest('Không thể tự khóa tài khoản của mình');
    if (user.role === 'ADMIN') throw badRequest('Không thể khóa tài khoản quản trị viên khác');
    locked ? user.lock() : user.unlock();
    UserRepository.updateStatus(user);
    return user;
  },

  listExperts({ status = 'PENDING' } = {}) {
    return UserRepository.listExperts({ status: status === 'ALL' ? null : check.oneOf(status, 'Trạng thái', ['PENDING', 'APPROVED', 'REJECTED']) });
  },

  /** Duyệt / từ chối hồ sơ chuyên gia (kiểm tra chứng chỉ hành nghề). */
  verifyExpert(expertId, approve) {
    const expert = UserRepository.findById(Number(expertId));
    if (!expert || expert.role !== 'EXPERT') throw notFound('Không tìm thấy chuyên gia');
    approve ? expert.approve() : expert.reject();
    UserRepository.updateExpertProfile(expert);
    return expert;
  },
};
