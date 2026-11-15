import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { HouseholdService } from '../services/householdService.js';
import { FamilyPlanService } from '../services/familyPlanService.js';
import { FamilyMealService } from '../services/familyMealService.js';

/**
 * API gia đình – luôn chạy dưới tài khoản thật của người quản lý (không qua cơ chế X-Acting-As).
 */
const r = Router();
r.use('/household', requireAuth, requireRole('USER'));

// Thành viên & cài đặt
r.get('/household', (req, res) => res.json(HouseholdService.get(req.user)));
r.put('/household', (req, res) => res.json(HouseholdService.update(req.user, req.body || {})));
r.post('/household/members', (req, res) => res.status(201).json(HouseholdService.addMember(req.user, req.body || {})));
r.put('/household/members/:id', (req, res) => res.json(HouseholdService.updateMember(req.user, req.params.id, req.body || {})));
r.delete('/household/members/:id', (req, res) => {
  HouseholdService.removeMember(req.user, req.params.id);
  res.status(204).end();
});

// Thực đơn gia đình (mâm cơm chung)
r.post('/household/plans/generate', (req, res) => res.status(201).json(FamilyPlanService.generate(req.user, req.body || {})));
r.get('/household/plans', (req, res) => res.json(FamilyPlanService.list(req.user)));
r.get('/household/plans/:id', (req, res) => res.json(FamilyPlanService.get(req.user, req.params.id)));
r.delete('/household/plans/:id', (req, res) => {
  FamilyPlanService.remove(req.user, req.params.id);
  res.status(204).end();
});
r.get('/household/plans/:id/grocery', (req, res) => res.json(FamilyPlanService.grocery(req.user, req.params.id, req.query)));
r.post('/household/plans/:id/log', (req, res) => res.status(201).json(FamilyPlanService.logMeal(req.user, req.params.id, req.body || {})));

// Ghi cả mâm (chia phần theo nhu cầu)
r.post('/household/meals/preview', (req, res) => res.json(FamilyMealService.preview(req.user, req.body || {})));
r.post('/household/meals', (req, res) => res.status(201).json(FamilyMealService.create(req.user, req.body || {})));
r.get('/household/meals', (req, res) => res.json(FamilyMealService.list(req.user, req.query.date)));
r.delete('/household/meals/:id', (req, res) => {
  FamilyMealService.remove(req.user, req.params.id);
  res.status(204).end();
});

export default r;
