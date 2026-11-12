import bcrypt from 'bcryptjs';
import { Role } from './enums.js';

/** Lớp trừu tượng: tài khoản trong hệ thống. */
export class User {
  #passwordHash;

  constructor({ id, email, fullName, role, status = 'ACTIVE', createdAt, passwordHash = null }) {
    if (new.target === User) throw new Error('User là lớp trừu tượng, hãy dùng Member/Expert/Admin');
    this.id = id;
    this.email = email;
    this.fullName = fullName;
    this.role = role;
    this.status = status;
    this.createdAt = createdAt;
    this.#passwordHash = passwordHash;
  }

  static hashPassword(plain) {
    return bcrypt.hashSync(plain, 10);
  }

  verifyPassword(plain) {
    return !!this.#passwordHash && bcrypt.compareSync(plain, this.#passwordHash);
  }

  isActive() {
    return this.status === 'ACTIVE';
  }

  hasRole(...roles) {
    return roles.includes(this.role);
  }

  lock() {
    this.status = 'LOCKED';
  }

  unlock() {
    this.status = 'ACTIVE';
  }

  toJSON() {
    return { id: this.id, email: this.email, fullName: this.fullName, role: this.role, status: this.status, createdAt: this.createdAt };
  }

  /** Factory: tạo đúng lớp con theo vai trò. */
  static fromRow(row, expertRow = null) {
    const data = {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
      status: row.status,
      createdAt: row.created_at,
      passwordHash: row.password_hash,
    };
    if (row.managed_by) return new Dependent({ ...data, managedBy: row.managed_by });
    if (row.role === Role.EXPERT) return new Expert(data, expertRow || {});
    if (row.role === Role.ADMIN) return new Admin(data);
    return new Member(data);
  }
}

/** Người dùng cuối: tự theo dõi dinh dưỡng của mình. */
export class Member extends User {
  constructor(data) {
    super({ ...data, role: Role.USER });
  }

  canTrackNutrition() {
    return this.isActive();
  }
}

/**
 * Thành viên gia đình phụ thuộc (ông bà, trẻ nhỏ...): có hồ sơ dinh dưỡng đầy đủ nhưng KHÔNG đăng nhập.
 * Người quản lý (managedBy) xem/ghi thay qua cơ chế ủy quyền (header X-Acting-As).
 */
export class Dependent extends Member {
  constructor({ managedBy, ...data }) {
    super(data);
    this.managedBy = managedBy;
  }

  verifyPassword() {
    return false;
  }

  isManagedBy(user) {
    return !!user && this.managedBy === user.id;
  }

  toJSON() {
    return { ...super.toJSON(), email: null, managedBy: this.managedBy, isDependent: true };
  }
}

/** Chuyên gia (bác sĩ / chuyên gia dinh dưỡng / huấn luyện viên). */
export class Expert extends User {
  constructor(data, profile = {}) {
    super({ ...data, role: Role.EXPERT });
    this.expertType = profile.expert_type ?? profile.expertType ?? 'NUTRITIONIST';
    this.specialty = profile.specialty ?? '';
    this.licenseNo = profile.license_no ?? profile.licenseNo ?? '';
    this.bio = profile.bio ?? '';
    this.yearsExperience = profile.years_experience ?? profile.yearsExperience ?? 0;
    this.verificationStatus = profile.verification_status ?? profile.verificationStatus ?? 'PENDING';
  }

  isVerified() {
    return this.verificationStatus === 'APPROVED';
  }

  approve() {
    this.verificationStatus = 'APPROVED';
  }

  reject() {
    this.verificationStatus = 'REJECTED';
  }

  toJSON() {
    return {
      ...super.toJSON(),
      expert: {
        expertType: this.expertType,
        specialty: this.specialty,
        licenseNo: this.licenseNo,
        bio: this.bio,
        yearsExperience: this.yearsExperience,
        verificationStatus: this.verificationStatus,
      },
    };
  }
}

/** Quản trị viên hệ thống. */
export class Admin extends User {
  constructor(data) {
    super({ ...data, role: Role.ADMIN });
  }

  canManageSystem() {
    return this.isActive();
  }
}
