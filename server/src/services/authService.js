import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { Dependent, User } from '../domain/User.js';
import { UserRepository } from '../repositories/userRepository.js';
import { DEMO_EMAILS } from '../db/demoAccounts.js';
import { badRequest, check, conflict, forbidden, unauthorized } from '../utils/common.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const AuthService = {
  validatePassword(password) {
    if (typeof password !== 'string' || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      throw badRequest('Mật khẩu tối thiểu 8 ký tự, gồm cả chữ và số');
    }
  },

  register({ email, password, fullName, role = 'USER', expert = null }) {
    const mail = String(email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(mail)) throw badRequest('Email không hợp lệ');
    this.validatePassword(password);
    const name = check.string(fullName, 'Họ tên', { min: 2, max: 100 });
    if (!['USER', 'EXPERT'].includes(role)) throw badRequest('Vai trò đăng ký không hợp lệ');
    if (UserRepository.findByEmail(mail)) throw conflict('Email đã được sử dụng');
    let expertData = null;
    if (role === 'EXPERT') {
      expertData = {
        expertType: check.oneOf(expert?.expertType, 'Loại chuyên gia', ['NUTRITIONIST', 'DOCTOR', 'COACH']),
        specialty: check.string(expert?.specialty, 'Chuyên môn', { min: 2, max: 200 }),
        licenseNo: check.string(expert?.licenseNo, 'Số chứng chỉ hành nghề', { min: 3, max: 50 }),
        bio: check.string(expert?.bio, 'Giới thiệu', { min: 0, max: 1000, optional: true }) || '',
        yearsExperience: check.number(expert?.yearsExperience ?? 0, 'Số năm kinh nghiệm', { min: 0, max: 60 }),
        verificationStatus: 'PENDING', // chờ quản trị viên duyệt
      };
    }
    const user = UserRepository.create({ email: mail, passwordHash: User.hashPassword(password), fullName: name, role, expert: expertData });
    return { token: this.issueToken(user), user };
  },

  login({ email, password }) {
    const user = UserRepository.findByEmail(String(email || '').trim().toLowerCase());
    // Thành viên phụ thuộc không có quyền đăng nhập (trả lỗi giống sai mật khẩu để không lộ thông tin)
    if (!user || user instanceof Dependent || !user.verifyPassword(String(password || ''))) throw unauthorized('Email hoặc mật khẩu không đúng');
    if (!user.isActive()) throw forbidden('Tài khoản đã bị khóa. Liên hệ quản trị viên.');
    return { token: this.issueToken(user), user };
  },

  issueToken(user) {
    return jwt.sign({ sub: user.id, role: user.role, tv: UserRepository.tokenVersion(user.id) }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
  },

  /** Tài khoản demo dùng chung (mật khẩu công khai): không cho đổi mật khẩu, xóa hay đăng xuất hàng loạt. */
  guardDemo(user) {
    if (DEMO_EMAILS.includes(user.email)) throw forbidden('Tài khoản demo dùng chung nên không đổi mật khẩu hay xóa được. Hãy tạo tài khoản riêng để thử.');
  },

  /** Giải mã token và nạp người dùng hiện tại. */
  authenticate(token) {
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret);
    } catch {
      throw unauthorized('Phiên đăng nhập hết hạn, vui lòng đăng nhập lại');
    }
    const user = UserRepository.findById(Number(payload.sub));
    if (!user) throw unauthorized();
    if ((payload.tv ?? 0) !== UserRepository.tokenVersion(user.id)) throw unauthorized('Phiên đăng nhập đã kết thúc, vui lòng đăng nhập lại');
    if (!user.isActive()) throw forbidden('Tài khoản đã bị khóa');
    return user;
  },

  changePassword(user, { currentPassword, newPassword }) {
    this.guardDemo(user);
    const fresh = UserRepository.findByEmail(user.email);
    if (!fresh.verifyPassword(String(currentPassword || ''))) throw badRequest('Mật khẩu hiện tại không đúng');
    this.validatePassword(newPassword);
    UserRepository.updatePassword(user.id, User.hashPassword(newPassword));
    UserRepository.bumpTokenVersion(user.id);
    return { token: this.issueToken(user) };
  },

  logoutAll(user) {
    this.guardDemo(user);
    UserRepository.bumpTokenVersion(user.id);
  },

  deleteAccount(user, { password }) {
    if (user instanceof Dependent) throw forbidden();
    this.guardDemo(user);
    const fresh = UserRepository.findByEmail(user.email);
    if (!fresh.verifyPassword(String(password || ''))) throw badRequest('Mật khẩu không đúng');
    UserRepository.deleteAccount(user.id);
  },
};
