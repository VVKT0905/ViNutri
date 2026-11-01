import { Router } from 'express';
import { requireAuth, requireRole, requireVerifiedExpert } from '../middleware/auth.js';
import { ExpertService, ChatService, AppointmentService } from '../services/consultationService.js';
import { MealPlanService } from '../services/mealPlanService.js';
import { ReportService } from '../services/reportService.js';
import { AdminService } from '../services/adminService.js';
import { UserRepository } from '../repositories/userRepository.js';
import { check } from '../utils/common.js';

const r = Router();
r.use(requireAuth);

// ----- Nhóm 7: Kết nối chuyên gia (người dùng) -----
r.get('/experts', (req, res) => res.json(ExpertService.listExperts(req.user)));
r.post('/connections', requireRole('USER'), (req, res) => res.status(201).json(ExpertService.requestConnection(req.user, req.body || {})));
r.get('/connections', (req, res) => res.json(ExpertService.myConnections(req.user)));
r.post('/connections/:id/accept', requireVerifiedExpert, (req, res) => res.json(ExpertService.respond(req.user, req.params.id, true)));
r.post('/connections/:id/reject', requireVerifiedExpert, (req, res) => res.json(ExpertService.respond(req.user, req.params.id, false)));
r.post('/connections/:id/revoke', (req, res) => res.json(ExpertService.revoke(req.user, req.params.id)));

// Chat
r.get('/connections/:id/messages', (req, res) => res.json(ChatService.list(req.user, req.params.id, req.query.after)));
r.post('/connections/:id/messages', (req, res) => res.status(201).json(ChatService.send(req.user, req.params.id, req.body?.content)));

// Lịch hẹn video call
r.get('/appointments', (req, res) => res.json(AppointmentService.list(req.user)));
r.post('/connections/:id/appointments', (req, res) => res.status(201).json(AppointmentService.create(req.user, req.params.id, req.body || {})));
r.post('/appointments/:id/:action', (req, res) => res.json(AppointmentService.transition(req.user, req.params.id, req.params.action)));

// ----- Cổng chuyên gia -----
r.get('/expert/profile', requireRole('EXPERT'), (req, res) => res.json(req.user));
r.put('/expert/profile', requireRole('EXPERT'), (req, res) => {
  const e = req.user;
  const b = req.body || {};
  e.specialty = check.string(b.specialty ?? e.specialty, 'Chuyên môn', { min: 2, max: 200 });
  e.bio = check.string(b.bio ?? e.bio, 'Giới thiệu', { min: 0, max: 1000, optional: true }) || '';
  e.yearsExperience = check.number(b.yearsExperience ?? e.yearsExperience, 'Số năm kinh nghiệm', { min: 0, max: 60 });
  UserRepository.updateExpertProfile(e);
  res.json(e);
});
r.get('/expert/clients', requireVerifiedExpert, (req, res) => res.json(ExpertService.clients(req.user)));
r.get('/expert/clients/:id', requireVerifiedExpert, (req, res) => res.json(ExpertService.clientOverview(req.user, req.params.id, req.query)));
r.get('/expert/clients/:id/report.pdf', requireVerifiedExpert, async (req, res) => {
  ExpertService.assertCanView(req.user, req.params.id);
  const report = ReportService.build(Number(req.params.id), req.query);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="ViNutri_KhachHang_${req.params.id}.pdf"`);
  res.send(await ReportService.exportPdf(report));
});
r.post('/expert/clients/:id/meal-plans/draft', requireVerifiedExpert, (req, res) => res.json(MealPlanService.draftForClient(req.user, Number(req.params.id), req.body || {})));
r.post('/expert/clients/:id/meal-plans', requireVerifiedExpert, (req, res) => res.status(201).json(MealPlanService.prescribe(req.user, Number(req.params.id), req.body || {})));

// ----- Quản trị -----
const admin = requireRole('ADMIN');
r.get('/admin/stats', admin, (_req, res) => res.json(AdminService.stats()));
r.get('/admin/users', admin, (req, res) => res.json(AdminService.listUsers(req.query)));
r.post('/admin/users/:id/lock', admin, (req, res) => res.json(AdminService.setLocked(req.user, req.params.id, true)));
r.post('/admin/users/:id/unlock', admin, (req, res) => res.json(AdminService.setLocked(req.user, req.params.id, false)));
r.get('/admin/experts', admin, (req, res) => res.json(AdminService.listExperts(req.query)));
r.post('/admin/experts/:id/approve', admin, (req, res) => res.json(AdminService.verifyExpert(req.params.id, true)));
r.post('/admin/experts/:id/reject', admin, (req, res) => res.json(AdminService.verifyExpert(req.params.id, false)));

export default r;
