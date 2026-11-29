import { randomUUID } from 'node:crypto';
import { q, transaction } from '../db/database.js';
import { User } from '../domain/User.js';

function hydrate(row) {
  if (!row) return null;
  const expertRow = row.role === 'EXPERT' ? q.get('SELECT * FROM expert_profiles WHERE user_id = ?', row.id) : null;
  return User.fromRow(row, expertRow);
}

export const UserRepository = {
  findById(id) {
    return hydrate(q.get('SELECT * FROM users WHERE id = ?', id));
  },

  findByEmail(email) {
    return hydrate(q.get('SELECT * FROM users WHERE email = ?', String(email).toLowerCase()));
  },

  create({ email, passwordHash, fullName, role, expert = null }) {
    return transaction(() => {
      const { lastInsertRowid } = q.run('INSERT INTO users (email, password_hash, full_name, role) VALUES (?, ?, ?, ?)', email.toLowerCase(), passwordHash, fullName, role);
      const id = Number(lastInsertRowid);
      if (role === 'EXPERT') {
        q.run(
          'INSERT INTO expert_profiles (user_id, expert_type, specialty, license_no, bio, years_experience, verification_status) VALUES (?, ?, ?, ?, ?, ?, ?)',
          id,
          expert?.expertType || 'NUTRITIONIST',
          expert?.specialty || '',
          expert?.licenseNo || '',
          expert?.bio || '',
          expert?.yearsExperience || 0,
          expert?.verificationStatus || 'PENDING',
        );
      }
      q.run('INSERT INTO user_settings (user_id) VALUES (?)', id);
      return this.findById(id);
    });
  },

  updateStatus(user) {
    q.run('UPDATE users SET status = ? WHERE id = ?', user.status, user.id);
  },

  updatePassword(id, passwordHash) {
    q.run('UPDATE users SET password_hash = ? WHERE id = ?', passwordHash, id);
  },

  tokenVersion(id) {
    return q.get('SELECT token_version AS v FROM users WHERE id = ?', id)?.v ?? 0;
  },

  bumpTokenVersion(id) {
    q.run('UPDATE users SET token_version = token_version + 1 WHERE id = ?', id);
  },

  /** Xóa tài khoản và mọi dữ liệu (khóa ngoại ON DELETE CASCADE lo phần còn lại, kể cả thành viên phụ thuộc). */
  deleteAccount(id) {
    transaction(() => {
      q.run('DELETE FROM chat_messages WHERE sender_id = ?', id);
      q.run('DELETE FROM chat_messages WHERE sender_id IN (SELECT id FROM users WHERE managed_by = ?)', id);
      q.run('DELETE FROM users WHERE id = ?', id);
    });
  },

  updateName(id, fullName) {
    q.run('UPDATE users SET full_name = ? WHERE id = ?', fullName, id);
  },

  updateExpertProfile(expert) {
    q.run(
      'UPDATE expert_profiles SET expert_type = ?, specialty = ?, license_no = ?, bio = ?, years_experience = ?, verification_status = ? WHERE user_id = ?',
      expert.expertType,
      expert.specialty,
      expert.licenseNo,
      expert.bio,
      expert.yearsExperience,
      expert.verificationStatus,
      expert.id,
    );
  },

  /** Tạo thành viên phụ thuộc: email giả trong miền dành riêng .invalid (RFC 2606), không có mật khẩu. */
  createDependent({ ownerId, fullName }) {
    return transaction(() => {
      const email = `dependent-${ownerId}-${randomUUID().slice(0, 8)}@vinutri.invalid`;
      const { lastInsertRowid } = q.run("INSERT INTO users (email, password_hash, full_name, role, managed_by) VALUES (?, '', ?, 'USER', ?)", email, fullName, ownerId);
      const id = Number(lastInsertRowid);
      q.run('INSERT INTO user_settings (user_id, water_reminder_enabled) VALUES (?, 0)', id);
      return this.findById(id);
    });
  },

  updateName(id, fullName) {
    q.run('UPDATE users SET full_name = ? WHERE id = ?', fullName, id);
  },

  delete(id) {
    q.run('DELETE FROM users WHERE id = ?', id);
  },

  list({ role = null, q: keyword = '', limit = 100 } = {}) {
    const like = `%${keyword.toLowerCase()}%`;
    const rows = q.all(
      `SELECT * FROM users WHERE managed_by IS NULL AND (? IS NULL OR role = ?) AND (lower(full_name) LIKE ? OR email LIKE ?) ORDER BY created_at DESC, id DESC LIMIT ?`,
      role,
      role,
      like,
      like,
      limit,
    );
    return rows.map(hydrate);
  },

  listExperts({ status = 'APPROVED' } = {}) {
    const rows = q.all(
      `SELECT u.* FROM users u JOIN expert_profiles e ON e.user_id = u.id
       WHERE (? IS NULL OR e.verification_status = ?) AND u.status = 'ACTIVE' ORDER BY u.full_name`,
      status,
      status,
    );
    return rows.map(hydrate);
  },

  stats() {
    return {
      users: q.get("SELECT COUNT(*) AS n FROM users WHERE role = 'USER' AND managed_by IS NULL").n,
      dependents: q.get('SELECT COUNT(*) AS n FROM users WHERE managed_by IS NOT NULL').n,
      experts: q.get("SELECT COUNT(*) AS n FROM users WHERE role = 'EXPERT'").n,
      pendingExperts: q.get("SELECT COUNT(*) AS n FROM expert_profiles WHERE verification_status = 'PENDING'").n,
      lockedUsers: q.get("SELECT COUNT(*) AS n FROM users WHERE status = 'LOCKED'").n,
      foods: q.get('SELECT COUNT(*) AS n FROM foods').n,
      userFoods: q.get("SELECT COUNT(*) AS n FROM foods WHERE source IN ('USER','AI')").n,
      diaryEntries7d: q.get("SELECT COUNT(*) AS n FROM diary_entries WHERE logged_at >= datetime('now','-7 days')").n,
      activeUsers7d: q.get("SELECT COUNT(DISTINCT user_id) AS n FROM diary_entries WHERE logged_at >= datetime('now','-7 days')").n,
      connections: q.get("SELECT COUNT(*) AS n FROM expert_connections WHERE status = 'ACCEPTED'").n,
    };
  },
};
