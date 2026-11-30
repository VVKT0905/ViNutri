// Chạy Gradle wrapper của client/android (Windows/macOS/Linux) kèm JAVA_HOME / ANDROID_HOME mặc định.
// Dùng: node scripts/gradle.mjs bundleRelease   |   node scripts/gradle.mjs assembleDebug
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const androidDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'android');
const isWin = process.platform === 'win32';
const env = { ...process.env };

// JDK: ưu tiên JAVA_HOME; nếu không có thì dùng JBR đi kèm Android Studio.
if (!env.JAVA_HOME) {
  const jbr = [
    'C:\\Program Files\\Android\\Android Studio\\jbr',
    '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
    '/opt/android-studio/jbr',
  ].find((p) => existsSync(p));
  if (jbr) env.JAVA_HOME = jbr;
}
// Android SDK
if (!env.ANDROID_HOME && !env.ANDROID_SDK_ROOT) {
  const sdk = [
    env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Android', 'Sdk'),
    env.HOME && join(env.HOME, 'Library', 'Android', 'sdk'),
    env.HOME && join(env.HOME, 'Android', 'Sdk'),
  ].find((p) => p && existsSync(p));
  if (sdk) env.ANDROID_HOME = sdk;
}

const args = process.argv.slice(2);
if (!args.length) {
  console.error('Thiếu tác vụ Gradle, ví dụ: bundleRelease');
  process.exit(2);
}
const cmd = isWin ? join(androidDir, 'gradlew.bat') : join(androidDir, 'gradlew');
// Node >= 22 không cho spawn trực tiếp file .bat nếu không có shell
const r = spawnSync(isWin ? `"${cmd}"` : cmd, args, { cwd: androidDir, env, stdio: 'inherit', shell: isWin });
if (r.error) console.error(r.error);
process.exit(r.status ?? 1);
