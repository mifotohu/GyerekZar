import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { WebSocketServer, WebSocket } from 'ws';
import {
  addAppRuleForDevice,
  addChildDevice,
  changeParentPin,
  clearRemoteLockForDevice,
  createSessionToken,
  deleteAppRuleForDevice,
  deleteChildDevice,
  expireLocksIfNeeded,
  findDevice,
  getApkDownloadUrl,
  getFamilyPolicySnapshot,
  getParentProfile,
  isEnvPinActive,
  isPinConfigured,
  pairChildDeviceByCode,
  recordChildHeartbeat,
  resetDailyUsageCounters,
  setApkDownloadUrl,
  setRemoteLockForDevice,
  setupInitialParentAndPin,
  updateAppRuleForDevice,
  updateScheduleForDevice,
  verifyParentPin,
  verifySessionToken,
} from './server/store.ts';
import {
  ANDROID_APK_VERSION,
  buildAndroidProjectZip,
  generateAndroidProjectFiles,
} from './server/androidProjectGenerator.ts';
import { generateInstallGuideText } from './server/installGuideGenerator.ts';
import type { AppCategory, AppFilterStatus } from './src/types/parental.ts';

const PORT = Number(process.env.PORT || 3000);
const app = express();
app.use(express.json({ limit: '1mb' }));

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  try {
    const pathname = new URL(request.url || '/', 'http://localhost').pathname;
    if (pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  } catch {
    socket.destroy();
  }
});

function broadcastFamilyUpdate(): void {
  const payload = JSON.stringify({
    event: 'policy:updated',
    payload: getFamilyPolicySnapshot(),
  });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
}

wss.on('connection', (socket) => {
  socket.send(
    JSON.stringify({
      event: 'policy:init',
      payload: getFamilyPolicySnapshot(),
    })
  );
});

setInterval(() => {
  if (expireLocksIfNeeded()) {
    broadcastFamilyUpdate();
  }
}, 5000);

function extractBearerToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return undefined;
  return authHeader.slice(7).trim();
}

function requireParentAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!verifySessionToken(token)) {
    res.status(401).json({ error: 'Szülői PIN hitelesítés szükséges.' });
    return;
  }
  next();
}

function resolvePublicServerUrl(req: Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && envUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000');
  const safeHost = /^[a-zA-Z0-9.:-]+$/.test(rawHost) ? rawHost : 'localhost:3000';
  const protoHeader = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  const proto = protoHeader === 'https' ? 'https' : 'http';
  return `${proto}://${safeHost}`;
}

// --- Auth & Parent Registration Endpoints ---
app.get('/api/auth/status', (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  res.json({
    pinConfigured: isPinConfigured(),
    usingEnvOverride: isEnvPinActive(),
    authenticated: verifySessionToken(token),
    parent: getParentProfile(),
  });
});

app.post('/api/auth/setup-pin', (req: Request, res: Response) => {
  const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : undefined;
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : undefined;
  const result = setupInitialParentAndPin({ pin, name, email });
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  const token = createSessionToken();
  broadcastFamilyUpdate();
  res.status(201).json({ token });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  if (!isPinConfigured() && !isEnvPinActive()) {
    res.status(400).json({ error: 'Előbb regisztrálja a szülői fiókot és állítsa be a PIN-kódot.' });
    return;
  }
  const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
  if (!verifyParentPin(pin)) {
    res.status(401).json({ error: 'Hibás szülői PIN-kód.' });
    return;
  }
  const token = createSessionToken();
  res.json({ token });
});

app.post('/api/pin/change', requireParentAuth, (req: Request, res: Response) => {
  const currentPin = typeof req.body?.currentPin === 'string' ? req.body.currentPin.trim() : '';
  const newPin = typeof req.body?.newPin === 'string' ? req.body.newPin.trim() : '';
  const result = changeParentPin(currentPin, newPin);
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  broadcastFamilyUpdate();
  res.json({ ok: true });
});

// --- Device & Child Sync Endpoints ---
app.get('/api/device/state', (_req: Request, res: Response) => {
  res.json(getFamilyPolicySnapshot());
});

app.get('/api/device/single', (req: Request, res: Response) => {
  const deviceId = typeof req.query.deviceId === 'string' ? req.query.deviceId : undefined;
  const pairingCode = typeof req.query.pairingCode === 'string' ? req.query.pairingCode : undefined;
  const device = findDevice(deviceId, pairingCode);
  if (!device) {
    res.status(404).json({ error: 'Készülék nem található.' });
    return;
  }
  res.json(device);
});

app.post('/api/device/pair', (req: Request, res: Response) => {
  const pairingCode = typeof req.body?.pairingCode === 'string' ? req.body.pairingCode : '';
  const deviceModel = typeof req.body?.deviceModel === 'string' ? req.body.deviceModel : undefined;
  const result = pairChildDeviceByCode(pairingCode, deviceModel);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  broadcastFamilyUpdate();
  res.json({ device: result.device, snapshot: result.snapshot });
});

app.post('/api/device/tick', (req: Request, res: Response) => {
  const deviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId : undefined;
  const pairingCode = typeof req.body?.pairingCode === 'string' ? req.body.pairingCode : undefined;
  const minutes =
    typeof req.body?.minutes === 'number' && Number.isFinite(req.body.minutes)
      ? Math.max(0, Math.min(30, Math.round(req.body.minutes)))
      : 0;
  const packageName =
    typeof req.body?.packageName === 'string' ? req.body.packageName.trim() : undefined;
  const result = recordChildHeartbeat(deviceId, pairingCode, minutes, packageName);
  if (!result) {
    res.status(404).json({ error: 'Készülék nem található.' });
    return;
  }
  broadcastFamilyUpdate();
  res.json(result);
});

app.post('/api/device/child-unlock', (req: Request, res: Response) => {
  const deviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId : '';
  const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
  if (!verifyParentPin(pin)) {
    res.status(401).json({ error: 'Hibás szülői PIN-kód.' });
    return;
  }
  const snapshot = clearRemoteLockForDevice(deviceId || 'ALL', 'child_pin');
  if (!snapshot) {
    res.status(404).json({ error: 'Készülék nem található.' });
    return;
  }
  broadcastFamilyUpdate();
  res.json({ ok: true, snapshot });
});

// --- Parent Protected Child Device Management ---
app.post('/api/devices', requireParentAuth, (req: Request, res: Response) => {
  const result = addChildDevice({
    childName: String(req.body?.childName || ''),
    deviceName: String(req.body?.deviceName || ''),
    deviceModel: typeof req.body?.deviceModel === 'string' ? req.body.deviceModel : undefined,
    dailyScreenTimeLimitMinutes:
      typeof req.body?.dailyScreenTimeLimitMinutes === 'number'
        ? req.body.dailyScreenTimeLimitMinutes
        : undefined,
  });
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  broadcastFamilyUpdate();
  res.status(201).json({ device: result.device, snapshot: result.snapshot });
});

app.delete('/api/devices/:deviceId', requireParentAuth, (req: Request, res: Response) => {
  const result = deleteChildDevice(String(req.params.deviceId));
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  broadcastFamilyUpdate();
  res.json(result.snapshot);
});

// --- Parent Protected Lock & Rule Mutations ---
app.post('/api/remote-lock', requireParentAuth, (req: Request, res: Response) => {
  const deviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId : 'ALL';
  const rawDuration = req.body?.durationMinutes;
  const durationMinutes =
    rawDuration === null || rawDuration === 0 || rawDuration === undefined
      ? null
      : Number(rawDuration);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
  const snapshot = setRemoteLockForDevice(
    deviceId,
    durationMinutes !== null && Number.isFinite(durationMinutes) ? durationMinutes : null,
    reason
  );
  if (!snapshot) {
    res.status(404).json({ error: 'Készülék nem található.' });
    return;
  }
  broadcastFamilyUpdate();
  res.json(snapshot);
});

app.post('/api/remote-unlock', requireParentAuth, (req: Request, res: Response) => {
  const deviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId : 'ALL';
  const snapshot = clearRemoteLockForDevice(deviceId, 'parent');
  if (!snapshot) {
    res.status(404).json({ error: 'Készülék nem található.' });
    return;
  }
  broadcastFamilyUpdate();
  res.json(snapshot);
});

app.put('/api/devices/:deviceId/rules', requireParentAuth, (req: Request, res: Response) => {
  const snapshot = updateScheduleForDevice(String(req.params.deviceId), {
    childName: req.body?.childName,
    deviceName: req.body?.deviceName,
    dailyScreenTimeLimitMinutes: req.body?.dailyScreenTimeLimitMinutes,
    usedScreenTimeTodayMinutes: req.body?.usedScreenTimeTodayMinutes,
    bedtimeEnabled: req.body?.bedtimeEnabled,
    bedtimeStart: req.body?.bedtimeStart,
    bedtimeEnd: req.body?.bedtimeEnd,
    defaultLockDurationMinutes: req.body?.defaultLockDurationMinutes,
    lockReason: req.body?.lockReason,
  });
  if (!snapshot) {
    res.status(404).json({ error: 'Készülék nem található.' });
    return;
  }
  broadcastFamilyUpdate();
  res.json(snapshot);
});

app.post('/api/devices/:deviceId/reset-usage', requireParentAuth, (req: Request, res: Response) => {
  const snapshot = resetDailyUsageCounters(String(req.params.deviceId));
  if (!snapshot) {
    res.status(404).json({ error: 'Készülék nem található.' });
    return;
  }
  broadcastFamilyUpdate();
  res.json(snapshot);
});

app.put('/api/devices/:deviceId/apps/:appId', requireParentAuth, (req: Request, res: Response) => {
  const deviceId = String(req.params.deviceId);
  const appId = String(req.params.appId);
  const status = req.body?.status as AppFilterStatus | undefined;
  const dailyLimitMinutes = req.body?.dailyLimitMinutes as number | undefined;
  const snapshot = updateAppRuleForDevice(deviceId, appId, { status, dailyLimitMinutes });
  if (!snapshot) {
    res.status(404).json({ error: 'Az alkalmazás vagy készülék nem található.' });
    return;
  }
  broadcastFamilyUpdate();
  res.json(snapshot);
});

app.post('/api/devices/:deviceId/apps', requireParentAuth, (req: Request, res: Response) => {
  const result = addAppRuleForDevice(String(req.params.deviceId), {
    appName: String(req.body?.appName || ''),
    packageName: String(req.body?.packageName || ''),
    category: (req.body?.category as AppCategory) || 'Egyéb',
    status: (req.body?.status as AppFilterStatus) || 'blocked',
    dailyLimitMinutes: Number(req.body?.dailyLimitMinutes || 30),
  });
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  broadcastFamilyUpdate();
  res.status(201).json(result.snapshot);
});

app.delete(
  '/api/devices/:deviceId/apps/:appId',
  requireParentAuth,
  (req: Request, res: Response) => {
    const snapshot = deleteAppRuleForDevice(String(req.params.deviceId), String(req.params.appId));
    if (!snapshot) {
      res.status(404).json({ error: 'Az alkalmazás vagy készülék nem található.' });
      return;
    }
    broadcastFamilyUpdate();
    res.json(snapshot);
  }
);

// --- Android APK Project Inspector, Config & ZIP Export ---
app.get('/api/apk-config', (_req: Request, res: Response) => {
  res.json({ apkDownloadUrl: getApkDownloadUrl() });
});

app.get('/api/android/version', (_req: Request, res: Response) => {
  res.json({
    versionCode: ANDROID_APK_VERSION.versionCode,
    versionName: ANDROID_APK_VERSION.versionName,
    apkDownloadUrl: getApkDownloadUrl(),
    notes: ANDROID_APK_VERSION.notes,
  });
});

app.put('/api/apk-config', requireParentAuth, (req: Request, res: Response) => {
  const raw = typeof req.body?.apkDownloadUrl === 'string' ? req.body.apkDownloadUrl : null;
  const result = setApkDownloadUrl(raw);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ apkDownloadUrl: result.apkDownloadUrl });
});

app.get('/api/android-files', (req: Request, res: Response) => {
  const serverUrl = resolvePublicServerUrl(req);
  res.json({
    serverUrl,
    apkDownloadUrl: getApkDownloadUrl(),
    files: generateAndroidProjectFiles(serverUrl),
  });
});

app.get('/api/telepitesi-utmutato', (req: Request, res: Response) => {
  const serverUrl = resolvePublicServerUrl(req);
  const text = generateInstallGuideText({
    serverUrl,
    apkDownloadUrl: getApkDownloadUrl(),
  });
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="GyerekZar-Telepitesi-Utmutato.txt"'
  );
  res.send(text);
});

app.get('/api/android-project.zip', async (req: Request, res: Response) => {
  try {
    const serverUrl = resolvePublicServerUrl(req);
    const buffer = await buildAndroidProjectZip(serverUrl);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="GyerekZar-Android-APK-Projekt.zip"');
    res.send(buffer);
  } catch {
    res.status(500).json({ error: 'Nem sikerült az Android projekt csomagolása.' });
  }
});

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    app.get('/dev-sw.js', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send(`
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', async () => {
  try {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: 'window' });
    for (const client of clients) {
      client.navigate(client.url);
    }
  } catch {}
});
`);
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server, path: '/vite-hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`GyerekZár szerver fut: http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Szerver indítási hiba:', err);
  process.exit(1);
});
