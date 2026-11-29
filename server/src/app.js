import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { config } from './config.js';
import userRoutes from './routes/userRoutes.js';
import consultationRoutes from './routes/consultationRoutes.js';
import householdRoutes from './routes/householdRoutes.js';
import { errorHandler } from './middleware/auth.js';
import { accessLog, cors, securityHeaders } from './middleware/security.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(securityHeaders);
  app.use(accessLog);
  app.use('/api', cors);
  app.use(express.json({ limit: '1mb' }));

  // Trang công khai (Google Play yêu cầu): chính sách quyền riêng tư, hướng dẫn xóa tài khoản
  app.get('/privacy', (_req, res) => res.sendFile(path.join(config.publicDir, 'privacy.html')));
  app.get('/account-deletion', (_req, res) => res.sendFile(path.join(config.publicDir, 'account-deletion.html')));
  app.get('/legal.css', (_req, res) => res.sendFile(path.join(config.publicDir, 'legal.css')));

  app.get('/api/health', (_req, res) => res.json({ ok: true, name: 'ViNutri', time: new Date().toISOString() }));
  app.use('/api', householdRoutes);
  app.use('/api', userRoutes);
  app.use('/api', consultationRoutes);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API không tồn tại', code: 'NOT_FOUND' }));

  // Phục vụ giao diện React đã build (một tiến trình Node duy nhất khi deploy)
  if (fs.existsSync(path.join(config.clientDist, 'index.html'))) {
    app.use(express.static(config.clientDist, { index: false, maxAge: '7d' }));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(config.clientDist, 'index.html')));
  } else {
    app.get('/', (_req, res) => res.type('text').send('ViNutri API đang chạy. Chạy "npm run build" để phục vụ giao diện, hoặc "npm run dev" để phát triển.'));
  }

  app.use(errorHandler);
  return app;
}
