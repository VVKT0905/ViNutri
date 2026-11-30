import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(here, '..');

// Nạp biến môi trường từ server/.env (Node >= 22 hỗ trợ sẵn, không cần dotenv)
const envFile = path.join(SERVER_ROOT, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const DEFAULT_SECRET = 'vinutri-dev-secret-change-me';

export const config = {
  env: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '0.0.0.0',
  dbPath: process.env.DB_PATH || path.join(SERVER_ROOT, 'data', 'vinutri.db'),
  jwtSecret: process.env.JWT_SECRET || DEFAULT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  gemini: {
    apiKey: process.env.GEMINI_API_KEY || '',
    model: process.env.GEMINI_MODEL || 'gemini-flash-latest',
    timeoutMs: Number(process.env.GEMINI_TIMEOUT_MS || 30000),
  },
  openFoodFacts: {
    baseUrl: process.env.OFF_BASE_URL || 'https://world.openfoodfacts.org',
    timeoutMs: 10000,
  },
  clientDist: process.env.CLIENT_DIST || path.resolve(SERVER_ROOT, '..', 'client', 'dist'),
  publicDir: path.join(SERVER_ROOT, 'public'),
  fontsDir: path.join(SERVER_ROOT, 'assets', 'fonts'),
  maxUploadBytes: 6 * 1024 * 1024,
  // Nguồn được gọi API từ trình duyệt khác máy chủ: app Android (Capacitor) chạy giao diện ở https://localhost
  corsOrigins: (process.env.CORS_ORIGINS || 'https://localhost,capacitor://localhost,http://localhost')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  rateLimit: {
    loginPerEmail: Number(process.env.RATE_LOGIN_PER_EMAIL || 10),
    loginPerIp: Number(process.env.RATE_LOGIN_PER_IP || 100),
    registerPerIp: Number(process.env.RATE_REGISTER_PER_IP || 20),
  },
  backup: {
    enabled: process.env.BACKUP_ENABLED !== 'false',
    dir: process.env.BACKUP_DIR || path.join(SERVER_ROOT, 'data', 'backups'),
    keep: Number(process.env.BACKUP_KEEP || 7),
  },
  // Production: đặt mật khẩu riêng cho tài khoản quản trị demo (không dùng mật khẩu công khai trong README)
  adminPassword: process.env.ADMIN_PASSWORD || '',
};

/** Không cho chạy production với khóa ký JWT mặc định hoặc quá ngắn. */
export function assertProductionConfig(cfg = config) {
  if (!cfg.isProduction) return;
  if (!cfg.jwtSecret || cfg.jwtSecret === DEFAULT_SECRET || cfg.jwtSecret.length < 32) {
    throw new Error('JWT_SECRET phải được đặt (ít nhất 32 ký tự ngẫu nhiên) khi NODE_ENV=production');
  }
}

