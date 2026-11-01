import { config } from './config.js';
import { getDb } from './db/database.js';
import { seedIfEmpty } from './db/seed.js';
import { createApp } from './app.js';

getDb();
await seedIfEmpty();

const app = createApp();
app.listen(config.port, config.host, () => {
  console.log(`[ViNutri] Server chạy tại http://localhost:${config.port} (${config.env})`);
  console.log(`[ViNutri] CSDL: ${config.dbPath}`);
  console.log(`[ViNutri] Gemini AI: ${config.gemini.apiKey ? `bật (${config.gemini.model})` : 'tắt – dùng chế độ giả lập'}`);
});
