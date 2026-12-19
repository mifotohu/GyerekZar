import fs from 'node:fs';
import path from 'node:path';
import { generateAndroidProjectFiles } from '../server/androidProjectGenerator.ts';

const rawServerUrl =
  process.env.GYEREKZAR_SERVER_URL?.trim() ||
  process.env.APP_URL?.trim() ||
  '';

const serverUrl = rawServerUrl
  ? rawServerUrl.replace('://ais-dev-', '://ais-pre-').replace(/\/+$/, '')
  : 'https://gyerekzar.ai.studio';

const outDir = path.resolve(process.cwd(), 'android-dist');
fs.rmSync(outDir, { recursive: true, force: true });

const files = generateAndroidProjectFiles(serverUrl);
for (const file of files) {
  const dest = path.join(outDir, file.path);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, file.content, 'utf-8');
}

console.log(`Exported ${files.length} Android project files to ${outDir} (server: ${serverUrl})`);
