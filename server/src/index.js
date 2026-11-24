import { config } from './config.js';
import { getDb } from './db/database.js';
import { rebuildDemoFamily, seedIfEmpty } from './db/seed.js';
import { rollDemoData } from './db/demoClock.js';
import { createApp } from './app.js';

getDb();
await seedIfEmpty();
const rollOpts = { onShift: (today) => rebuildDemoFamily(today) };
rollDemoData(rollOpts);
// Qua nửa đêm khi server vẫn chạy: kiểm tra mỗi giờ để dữ liệu demo luôn có "hôm nay"
setInterval(() => {
  try {
    rollDemoData(rollOpts);
  } catch (err) {
    console.error('[ViNutri] Không dời được dữ liệu demo:', err.message);
  }
}, 60 * 60 * 1000).unref();

const app = createApp();
app.listen(config.port, config.host, () => {
  console.log(`[ViNutri] Server chạy tại http://localhost:${config.port} (${config.env})`);
  console.log(`[ViNutri] CSDL: ${config.dbPath}`);
  console.log(`[ViNutri] Gemini AI: ${config.gemini.apiKey ? `bật (${config.gemini.model})` : 'tắt – dùng chế độ giả lập'}`);
});
