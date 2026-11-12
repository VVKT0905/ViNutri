import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { HouseholdService } from '../services/householdService.js';

/**
 * API gia đình – luôn chạy dưới tài khoản thật của người quản lý (không qua cơ chế X-Acting-As).
 */
const r = Router();
r.use('/household', requireAuth, requireRole('USER'));

r.get('/household', (req, res) => res.json(HouseholdService.get(req.user)));
r.put('/household', (req, res) => res.json(HouseholdService.update(req.user, req.body || {})));
r.post('/household/members', (req, res) => res.status(201).json(HouseholdService.addMember(req.user, req.body || {})));
r.put('/household/members/:id', (req, res) => res.json(HouseholdService.updateMember(req.user, req.params.id, req.body || {})));
r.delete('/household/members/:id', (req, res) => {
  HouseholdService.removeMember(req.user, req.params.id);
  res.status(204).end();
});

export default r;
