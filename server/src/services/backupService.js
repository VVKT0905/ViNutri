import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { getDb } from '../db/database.js';

const FILE_RE = /^vinutri-\d{4}-\d{2}-\d{2}\.db$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Sao lưu CSDL SQLite mỗi ngày bằng VACUUM INTO (bản sao nhất quán khi máy chủ vẫn chạy), giữ N bản gần nhất. */
export const BackupService = {
  run({ dir = config.backup.dir, keep = config.backup.keep, now = new Date() } = {}) {
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `vinutri-${now.toISOString().slice(0, 10)}.db`);
    if (fs.existsSync(file)) fs.rmSync(file);
    getDb().exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
    const files = fs.readdirSync(dir).filter((f) => FILE_RE.test(f)).sort();
    for (const old of files.slice(0, Math.max(0, files.length - keep))) fs.rmSync(path.join(dir, old));
    return file;
  },

  /** Chạy ngay khi khởi động rồi mỗi 24 giờ; lỗi chỉ ghi log, không làm sập máy chủ. */
  schedule() {
    if (config.dbPath === ':memory:' || !config.backup.enabled) return null;
    const tick = () => {
      try {
        const file = this.run();
        console.log(`[ViNutri] Đã sao lưu CSDL: ${path.basename(file)}`);
      } catch (err) {
        console.error('[ViNutri] Sao lưu CSDL lỗi:', err.message);
      }
    };
    tick();
    const timer = setInterval(tick, DAY_MS);
    timer.unref();
    return timer;
  },
};
