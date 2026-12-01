"""Đóng gói server + web dist thành vinutri-deploy.zip cho panel Pikamc (/home/container = thư mục server)."""
import os, secrets, shutil, subprocess, zipfile

ROOT = 'C:/Users/VVKT/Desktop/app dinh duong cho môn phanmem'
APP = ROOT + '/vinutri'
SECRETS = ROOT + '/_secrets'
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'bundle')
PORT = '25736'

shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(OUT)
for d in ('src', 'public', 'assets'):
    shutil.copytree(f'{APP}/server/{d}', f'{OUT}/{d}')
shutil.copy(f'{APP}/server/package.json', OUT)
shutil.copytree(f'{APP}/client/dist', f'{OUT}/client-dist')
subprocess.run('npm install --package-lock-only --no-audit --no-fund', cwd=OUT, shell=True, check=True)

# Biến môi trường production: giữ cố định giữa các lần đóng gói (lưu trong _secrets)
env_path = f'{SECRETS}/vinutri-server.env'
if not os.path.exists(env_path):
    gemini = ''
    for line in open(f'{APP}/server/.env', encoding='utf8'):
        if line.startswith('GEMINI_API_KEY='):
            gemini = line.strip().split('=', 1)[1]
    lines = [
        'NODE_ENV=production',
        f'PORT={PORT}',
        'HOST=0.0.0.0',
        f'JWT_SECRET={secrets.token_hex(32)}',
        f'ADMIN_PASSWORD={secrets.token_urlsafe(12)}',
        'CLIENT_DIST=/home/container/client-dist',
        'CORS_ORIGINS=https://localhost,capacitor://localhost,http://localhost,https://vinutri.wict.id.vn',
        f'GEMINI_API_KEY={gemini}',
    ]
    with open(env_path, 'w', encoding='utf8', newline='\n') as f:
        f.write('\n'.join(lines) + '\n')
shutil.copy(env_path, f'{OUT}/.env')
shutil.copy(f'{APP}/deploy/pikamc/index.js', f'{OUT}/index.js')
shutil.copy(f'{SECRETS}/vinutri-tunnel-token', f'{OUT}/.cloudflared-token')

zpath = os.path.join(HERE, 'vinutri-deploy.zip')
with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
    for base, _, files in os.walk(OUT):
        for fn in files:
            full = os.path.join(base, fn)
            z.write(full, os.path.relpath(full, OUT).replace('\\', '/'))
print('zip', round(os.path.getsize(zpath) / 1e6, 2), 'MB')
