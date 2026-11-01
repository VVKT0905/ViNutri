import { q } from '../db/database.js';
import { ExpertConnection, ChatMessage, Appointment } from '../domain/Consultation.js';

export const ConnectionRepository = {
  findById(id) {
    const r = q.get('SELECT * FROM expert_connections WHERE id = ?', id);
    return r ? ExpertConnection.fromRow(r) : null;
  },

  /** Kết nối còn hiệu lực (đang chờ hoặc đã chấp nhận) giữa 2 người. */
  findOpen(userId, expertId) {
    const r = q.get("SELECT * FROM expert_connections WHERE user_id = ? AND expert_id = ? AND status IN ('PENDING','ACCEPTED') ORDER BY id DESC LIMIT 1", userId, expertId);
    return r ? ExpertConnection.fromRow(r) : null;
  },

  insert(c) {
    const { lastInsertRowid } = q.run('INSERT INTO expert_connections (user_id, expert_id, status, message) VALUES (?, ?, ?, ?)', c.userId, c.expertId, c.status, c.message);
    return this.findById(Number(lastInsertRowid));
  },

  updateStatus(c) {
    q.run("UPDATE expert_connections SET status = ?, responded_at = datetime('now') WHERE id = ?", c.status, c.id);
  },

  /** Danh sách kết nối kèm thông tin người kia và số tin chưa đọc. */
  listFor(userId, asRole) {
    const mine = asRole === 'EXPERT' ? 'c.expert_id' : 'c.user_id';
    const other = asRole === 'EXPERT' ? 'c.user_id' : 'c.expert_id';
    return q.all(
      `SELECT c.*, u.full_name AS other_name, u.email AS other_email, e.expert_type, e.specialty,
        (SELECT COUNT(*) FROM chat_messages m WHERE m.connection_id = c.id AND m.sender_id <> ? AND m.read_at IS NULL) AS unread,
        (SELECT content FROM chat_messages m WHERE m.connection_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_message
       FROM expert_connections c JOIN users u ON u.id = ${other} LEFT JOIN expert_profiles e ON e.user_id = c.expert_id
       WHERE ${mine} = ? ORDER BY CASE c.status WHEN 'PENDING' THEN 0 WHEN 'ACCEPTED' THEN 1 ELSE 2 END, c.id DESC`,
      userId,
      userId,
    );
  },

  /** Các khách hàng đang kết nối với chuyên gia. */
  activeClientIds(expertId) {
    return q.all("SELECT user_id FROM expert_connections WHERE expert_id = ? AND status = 'ACCEPTED'", expertId).map((r) => r.user_id);
  },

  isActiveBetween(userId, expertId) {
    return !!q.get("SELECT 1 FROM expert_connections WHERE user_id = ? AND expert_id = ? AND status = 'ACCEPTED'", userId, expertId);
  },
};

export const ChatRepository = {
  list(connectionId, afterId = 0, limit = 200) {
    return q.all('SELECT * FROM chat_messages WHERE connection_id = ? AND id > ? ORDER BY id LIMIT ?', connectionId, afterId, limit).map(ChatMessage.fromRow);
  },

  insert(m) {
    const { lastInsertRowid } = q.run('INSERT INTO chat_messages (connection_id, sender_id, content) VALUES (?, ?, ?)', m.connectionId, m.senderId, m.content);
    return ChatMessage.fromRow(q.get('SELECT * FROM chat_messages WHERE id = ?', Number(lastInsertRowid)));
  },

  markRead(connectionId, readerId) {
    q.run("UPDATE chat_messages SET read_at = datetime('now') WHERE connection_id = ? AND sender_id <> ? AND read_at IS NULL", connectionId, readerId);
  },
};

export const AppointmentRepository = {
  findById(id) {
    const r = q.get('SELECT * FROM appointments WHERE id = ?', id);
    return r ? Appointment.fromRow(r) : null;
  },

  insert(a) {
    const { lastInsertRowid } = q.run(
      'INSERT INTO appointments (connection_id, scheduled_at, duration_min, status, meeting_url, note, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
      a.connectionId,
      a.scheduledAt,
      a.durationMin,
      a.status,
      a.meetingUrl,
      a.note,
      a.createdBy,
    );
    return this.findById(Number(lastInsertRowid));
  },

  update(a) {
    q.run('UPDATE appointments SET status = ?, meeting_url = ? WHERE id = ?', a.status, a.meetingUrl, a.id);
  },

  listForUser(userId) {
    return q.all(
      `SELECT a.*, c.user_id, c.expert_id, uu.full_name AS user_name, ue.full_name AS expert_name
       FROM appointments a JOIN expert_connections c ON c.id = a.connection_id
       JOIN users uu ON uu.id = c.user_id JOIN users ue ON ue.id = c.expert_id
       WHERE c.user_id = ? OR c.expert_id = ? ORDER BY a.scheduled_at DESC`,
      userId,
      userId,
    );
  },
};
