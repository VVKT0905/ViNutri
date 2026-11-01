import crypto from 'node:crypto';
import { badRequest } from '../utils/common.js';

/** Kết nối giữa người dùng và chuyên gia (người dùng gửi yêu cầu, chuyên gia chấp nhận). */
export class ExpertConnection {
  constructor({ id = null, userId, expertId, status = 'PENDING', message = null, requestedAt = null, respondedAt = null }) {
    Object.assign(this, { id, userId, expertId, status, message, requestedAt, respondedAt });
  }

  isActive() {
    return this.status === 'ACCEPTED';
  }

  involves(userId) {
    return this.userId === userId || this.expertId === userId;
  }

  accept() {
    if (this.status !== 'PENDING') throw badRequest('Chỉ chấp nhận được yêu cầu đang chờ');
    this.status = 'ACCEPTED';
  }

  reject() {
    if (this.status !== 'PENDING') throw badRequest('Chỉ từ chối được yêu cầu đang chờ');
    this.status = 'REJECTED';
  }

  /** Người dùng (hoặc chuyên gia) chấm dứt kết nối – chuyên gia mất quyền xem dữ liệu. */
  revoke() {
    if (!['PENDING', 'ACCEPTED'].includes(this.status)) throw badRequest('Kết nối đã kết thúc');
    this.status = 'REVOKED';
  }

  static fromRow(r) {
    return new ExpertConnection({ id: r.id, userId: r.user_id, expertId: r.expert_id, status: r.status, message: r.message, requestedAt: r.requested_at, respondedAt: r.responded_at });
  }
}

/** Tin nhắn trao đổi trong một kết nối. */
export class ChatMessage {
  constructor({ id = null, connectionId, senderId, content, sentAt = null, readAt = null }) {
    const text = String(content ?? '').trim();
    if (!text) throw badRequest('Tin nhắn không được để trống');
    if (text.length > 2000) throw badRequest('Tin nhắn tối đa 2000 ký tự');
    Object.assign(this, { id, connectionId, senderId, content: text, sentAt, readAt });
  }

  static fromRow(r) {
    return new ChatMessage({ id: r.id, connectionId: r.connection_id, senderId: r.sender_id, content: r.content, sentAt: r.sent_at, readAt: r.read_at });
  }
}

/** Lịch hẹn tư vấn video call. */
export class Appointment {
  constructor({ id = null, connectionId, scheduledAt, durationMin = 30, status = 'REQUESTED', meetingUrl = null, note = null, createdBy, createdAt = null }) {
    Object.assign(this, { id, connectionId, scheduledAt, durationMin, status, meetingUrl, note, createdBy, createdAt });
  }

  /** Tạo phòng họp Jitsi Meet (miễn phí, không cần tài khoản). */
  static generateMeetingUrl() {
    return `https://meet.jit.si/ViNutri-${crypto.randomBytes(6).toString('hex')}`;
  }

  confirm() {
    if (this.status !== 'REQUESTED') throw badRequest('Lịch hẹn không ở trạng thái chờ xác nhận');
    this.status = 'CONFIRMED';
    this.meetingUrl = this.meetingUrl || Appointment.generateMeetingUrl();
  }

  cancel() {
    if (['CANCELLED', 'COMPLETED'].includes(this.status)) throw badRequest('Lịch hẹn đã kết thúc');
    this.status = 'CANCELLED';
  }

  complete() {
    if (this.status !== 'CONFIRMED') throw badRequest('Chỉ hoàn thành được lịch đã xác nhận');
    this.status = 'COMPLETED';
  }

  static fromRow(r) {
    return new Appointment({ id: r.id, connectionId: r.connection_id, scheduledAt: r.scheduled_at, durationMin: r.duration_min, status: r.status, meetingUrl: r.meeting_url, note: r.note, createdBy: r.created_by, createdAt: r.created_at });
  }
}
