import { ExpertConnection, ChatMessage, Appointment } from '../domain/Consultation.js';
import { ConnectionRepository, ChatRepository, AppointmentRepository } from '../repositories/consultationRepository.js';
import { UserRepository } from '../repositories/userRepository.js';
import { DiaryRepository } from '../repositories/trackingRepository.js';
import { MeasurementRepository } from '../repositories/activityRepository.js';
import { MealPlanRepository } from '../repositories/mealPlanRepository.js';
import { ProfileService } from './profileService.js';
import { DiaryService } from './diaryService.js';
import { ReportService } from './reportService.js';
import { ActivityService } from './activityService.js';
import { AlertService } from './alertService.js';
import { addDays, badRequest, check, conflict, forbidden, notFound, todayISO } from '../utils/common.js';

function connectionView(row, asRole) {
  return {
    id: row.id,
    status: row.status,
    message: row.message,
    requestedAt: row.requested_at,
    respondedAt: row.responded_at,
    unread: row.unread,
    lastMessage: row.last_message,
    other: {
      id: asRole === 'EXPERT' ? row.user_id : row.expert_id,
      fullName: row.other_name,
      email: row.other_email,
      expertType: asRole === 'EXPERT' ? null : row.expert_type,
      specialty: asRole === 'EXPERT' ? null : row.specialty,
    },
  };
}

export const ExpertService = {
  /** Danh sách chuyên gia đã được duyệt để người dùng chọn. */
  listExperts(user) {
    return UserRepository.listExperts({ status: 'APPROVED' }).map((e) => ({
      ...e.toJSON(),
      email: undefined,
      connection: user ? ConnectionRepository.findOpen(user.id, e.id)?.status ?? null : null,
    }));
  },

  requestConnection(user, { expertId, message }) {
    if (user.role !== 'USER') throw forbidden('Chỉ người dùng mới gửi được yêu cầu kết nối');
    const expert = UserRepository.findById(Number(expertId));
    if (!expert || expert.role !== 'EXPERT' || !expert.isVerified()) throw notFound('Chuyên gia không tồn tại hoặc chưa được duyệt');
    if (ConnectionRepository.findOpen(user.id, expert.id)) throw conflict('Bạn đã gửi yêu cầu hoặc đang kết nối với chuyên gia này');
    return ConnectionRepository.insert(new ExpertConnection({ userId: user.id, expertId: expert.id, message: check.string(message, 'Lời nhắn', { min: 0, max: 500, optional: true }) }));
  },

  myConnections(user) {
    return ConnectionRepository.listFor(user.id, user.role).map((r) => connectionView(r, user.role));
  },

  ownConnection(user, id) {
    const c = ConnectionRepository.findById(Number(id));
    if (!c) throw notFound('Không tìm thấy kết nối');
    if (!c.involves(user.id)) throw forbidden();
    return c;
  },

  respond(expert, id, accept) {
    const c = this.ownConnection(expert, id);
    if (c.expertId !== expert.id) throw forbidden('Chỉ chuyên gia được yêu cầu mới phản hồi được');
    if (!expert.isVerified()) throw forbidden('Tài khoản chuyên gia chưa được duyệt');
    accept ? c.accept() : c.reject();
    ConnectionRepository.updateStatus(c);
    return c;
  },

  revoke(user, id) {
    const c = this.ownConnection(user, id);
    c.revoke();
    ConnectionRepository.updateStatus(c);
    return c;
  },

  // ----- Cổng chuyên gia -----
  assertCanView(expert, clientId) {
    if (expert.role !== 'EXPERT' || !expert.isVerified()) throw forbidden('Chỉ chuyên gia đã được duyệt');
    if (!ConnectionRepository.isActiveBetween(Number(clientId), expert.id)) throw forbidden('Người dùng chưa kết nối hoặc đã hủy kết nối với bạn');
  },

  /** Danh sách khách hàng + tóm tắt nhanh (BMI, năng lượng hôm nay, ngày ghi gần nhất, cảnh báo). */
  clients(expert) {
    const today = todayISO();
    return ConnectionRepository.activeClientIds(expert.id).map((uid) => {
      const u = UserRepository.findById(uid);
      const day = DiaryService.getDay(uid, today);
      const { body, goal } = ProfileService.getContext(uid);
      const dates = DiaryRepository.loggedDates(uid, addDays(today, -30), today);
      const alerts = AlertService.list(uid, { unreadOnly: false, limit: 5 }).items.filter((a) => a.alertDate >= addDays(today, -7));
      return {
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        bmi: body.summary().bmi,
        bmiCategory: body.summary().bmiCategory?.label ?? null,
        goalType: goal.goalType,
        conditions: goal.conditions,
        todayKcal: Math.round(day.totals().kcal),
        targetKcal: day.target?.calories ?? null,
        lastLogDate: dates.at(-1) ?? null,
        loggedDays30: dates.length,
        recentAlerts: alerts.length,
      };
    });
  },

  clientOverview(expert, clientId, { date, from, to } = {}) {
    this.assertCanView(expert, clientId);
    const uid = Number(clientId);
    const u = UserRepository.findById(uid);
    const day = DiaryService.getDay(uid, date || todayISO());
    return {
      user: u.toJSON(),
      profile: ProfileService.getProfile(uid),
      day,
      report: ReportService.publicView(ReportService.build(uid, { from, to })),
      progress: ActivityService.progress(uid, { range: 'quarter' }),
      latestMeasurement: MeasurementRepository.latest(uid),
      alerts: AlertService.list(uid, { limit: 20 }).items,
      plans: MealPlanRepository.listByUser(uid).map((p) => ({ id: p.id, title: p.title, source: p.source, startDate: p.startDate, endDate: p.endDate, createdBy: p.createdBy, status: p.status })),
    };
  },
};

export const ChatService = {
  list(user, connectionId, afterId = 0) {
    const c = ExpertService.ownConnection(user, connectionId);
    const messages = ChatRepository.list(c.id, Number(afterId) || 0);
    ChatRepository.markRead(c.id, user.id);
    return messages;
  },

  send(user, connectionId, content) {
    const c = ExpertService.ownConnection(user, connectionId);
    if (!c.isActive()) throw badRequest('Chỉ nhắn tin được khi kết nối đang hoạt động');
    return ChatRepository.insert(new ChatMessage({ connectionId: c.id, senderId: user.id, content }));
  },
};

export const AppointmentService = {
  list(user) {
    return AppointmentRepository.listForUser(user.id).map((r) => ({
      ...Appointment.fromRow(r),
      userName: r.user_name,
      expertName: r.expert_name,
      userId: r.user_id,
      expertId: r.expert_id,
    }));
  },

  create(user, connectionId, data) {
    const c = ExpertService.ownConnection(user, connectionId);
    if (!c.isActive()) throw badRequest('Kết nối chưa được chấp nhận');
    const scheduledAt = String(data.scheduledAt || '');
    const ts = Date.parse(scheduledAt);
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(scheduledAt) || Number.isNaN(ts)) throw badRequest('Thời gian hẹn không hợp lệ');
    if (ts < Date.now() - 5 * 60000) throw badRequest('Thời gian hẹn phải ở tương lai');
    const a = new Appointment({
      connectionId: c.id,
      scheduledAt: scheduledAt.slice(0, 16),
      durationMin: check.number(data.durationMin ?? 30, 'Thời lượng', { min: 15, max: 120 }),
      note: check.string(data.note, 'Ghi chú', { min: 0, max: 500, optional: true }),
      createdBy: user.id,
    });
    // Chuyên gia tạo lịch => xác nhận luôn và sinh phòng họp
    if (user.id === c.expertId) a.confirm();
    return AppointmentRepository.insert(a);
  },

  transition(user, id, action) {
    const a = AppointmentRepository.findById(Number(id));
    if (!a) throw notFound('Không tìm thấy lịch hẹn');
    const c = ExpertService.ownConnection(user, a.connectionId);
    if (action === 'confirm') {
      if (user.id !== c.expertId) throw forbidden('Chỉ chuyên gia xác nhận lịch hẹn');
      a.confirm();
    } else if (action === 'complete') {
      if (user.id !== c.expertId) throw forbidden();
      a.complete();
    } else if (action === 'cancel') {
      a.cancel();
    } else throw badRequest('Thao tác không hợp lệ');
    AppointmentRepository.update(a);
    return a;
  },
};
