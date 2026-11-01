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
  clientDist: path.resolve(SERVER_ROOT, '..', 'client', 'dist'),
  fontsDir: path.join(SERVER_ROOT, 'assets', 'fonts'),
  maxUploadBytes: 6 * 1024 * 1024,
};

if (config.isProduction && config.jwtSecret === DEFAULT_SECRET) {
  console.warn('[ViNutri] CẢNH BÁO: đang dùng JWT_SECRET mặc định. Hãy đặt JWT_SECRET trong server/.env khi deploy.');
}
