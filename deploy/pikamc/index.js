// Điểm vào trên host Pikamc (panel chạy /home/container/index.js).
// Pikamc chỉ nhận kết nối từ IP Việt Nam nên Cloudflare không vào thẳng port được:
// chạy thêm Cloudflare Tunnel để server tự kết nối RA Cloudflare (vinutri.wict.id.vn).
// Token tunnel: biến CF_TUNNEL_TOKEN hoặc file .cloudflared-token cạnh file này.
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
await import('./src/index.js');

function tunnelToken() {
  if (process.env.CF_TUNNEL_TOKEN) return process.env.CF_TUNNEL_TOKEN.trim();
  const f = path.join(ROOT, '.cloudflared-token');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : '';
}

function download(url, dest, redirects = 0) {
  return new Promise((resolve, reject) => {
    https
      .get(url, { headers: { 'User-Agent': 'vinutri' } }, (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects < 10) {
          res.resume();
          return resolve(download(new URL(res.headers.location, url).toString(), dest, redirects + 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        const tmp = `${dest}.part`;
        const out = fs.createWriteStream(tmp, { mode: 0o755 });
        res.pipe(out);
        out.on('finish', () => out.close(() => (fs.renameSync(tmp, dest), resolve(dest))));
        out.on('error', reject);
      })
      .on('error', reject);
  });
}

async function cloudflaredBin() {
  const arch = { x64: 'amd64', arm64: 'arm64', arm: 'arm' }[process.arch];
  if (process.platform !== 'linux' || !arch) return null;
  const bin = path.join(ROOT, 'bin', 'cloudflared');
  if (fs.existsSync(bin) && fs.statSync(bin).size > 1e6) return bin;
  fs.mkdirSync(path.dirname(bin), { recursive: true });
  console.log('[tunnel] Đang tải cloudflared (chỉ lần đầu)...');
  await download(`https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-${arch}`, bin);
  fs.chmodSync(bin, 0o755);
  return bin;
}

async function startTunnel(attempt = 0) {
  const token = tunnelToken();
  if (!token) return console.log('[tunnel] Không có token, bỏ qua.');
  let bin;
  try {
    bin = await cloudflaredBin();
  } catch (err) {
    console.error('[tunnel] Không tải được cloudflared:', err.message);
    return setTimeout(() => startTunnel(attempt + 1), 60_000).unref();
  }
  if (!bin) return console.log('[tunnel] Bỏ qua: chỉ chạy trên Linux.');
  const startedAt = Date.now();
  const proc = spawn(bin, ['tunnel', '--no-autoupdate', '--protocol', process.env.CF_TUNNEL_PROTOCOL || 'http2', 'run', '--token', token], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const log = (buf) =>
    String(buf)
      .split('\n')
      .forEach((l) => {
        if (l.trim() && (!/\sINF\s/.test(l) || /Registered tunnel connection|Starting tunnel/.test(l))) console.log('[tunnel]', l.trim());
      });
  proc.stdout.on('data', log);
  proc.stderr.on('data', log);
  proc.on('exit', (code) => {
    const next = Date.now() - startedAt > 60_000 ? 0 : attempt + 1;
    const wait = Math.min(60, 5 * 2 ** Math.min(next, 4));
    console.error(`[tunnel] cloudflared thoát (code ${code}), chạy lại sau ${wait}s`);
    setTimeout(() => startTunnel(next), wait * 1000).unref();
  });
  const stop = () => proc.kill('SIGTERM');
  process.once('SIGTERM', () => (stop(), process.exit(0)));
  process.once('SIGINT', () => (stop(), process.exit(0)));
}

startTunnel();
