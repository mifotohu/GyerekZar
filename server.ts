import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import {
  addAppRuleForDevice,
  addChildDevice,
  changeParentPin,
  clearRemoteLockForDevice,
  createAdminToken,
  createFamily,
  createSessionToken,
  deleteAppRuleForDevice,
  deleteBugReport,
  deleteChildDevice,
  deleteFamily,
  expireLocksIfNeeded,
  familySlugFromToken,
  findDevice,
  getApkDownloadUrl,
  getFamilyPolicySnapshot,
  isAdminConfigured,
  isAdminToken,
  isEnvPinActive,
  isPinConfigured,
  loadBugReport,
  loadFamily,
  loadIndex,
  pairChildDeviceByCode,
  recordChildHeartbeat,
  remoteStorageEnabled,
  resetDailyUsageCounters,
  resolveFamilyByPairingCode,
  saveBugReport,
  saveFamily,
  saveFamilyAndIndex,
  setFamilyDisabled,
  setRemoteLockForDevice,
  setupInitialParentAndPin,
  updateAppRuleForDevice,
  updateScheduleForDevice,
  verifyAdminPassword,
  verifyParentPin,
  type FamiliesIndex,
  type FamilyRecord,
} from './server/store.ts';
import { storageTableName } from './server/storage.ts';
import {
  ANDROID_APK_VERSION,
  buildAndroidProjectZip,
  generateAndroidProjectFiles,
} from './server/androidProjectGenerator.ts';
import { generateInstallGuideText } from './server/installGuideGenerator.ts';
import {
  bugReportEmailConfigured,
  bugReportRecipient,
  sendBugReportEmail,
} from './server/bugReportMail.ts';
import type { AppCategory, AppFilterStatus } from './src/types/parental.ts';

function resolvePort(): number {
  const portArgIdx = process.argv.indexOf('--port');
  if (portArgIdx !== -1 && process.argv[portArgIdx + 1]) {
    const cliPort = Number(process.argv[portArgIdx + 1]);
    if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;
  }
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  if (Number.isFinite(envPort) && envPort > 0 && envPort !== nginxPort) {
    return envPort;
  }
  return Number(process.env.DEFAULT_APP_PORT) || 3000;
}

const PORT = resolvePort();
const app = express();

// A hibabejelentéshez képernyőkép is jöhet (a böngésző kicsinyítve küldi).
app.use(express.json({ limit: '4mb' }));

/**
 * Szerver nélküli (Vercel) környezetben nincs folyamatosan futó szerver:
 * minden kérést másik példány is kiszolgálhat. Ezért nincs memóriabeli
 * állapot: minden kérés betölti az adatbázisból, amire szüksége van, és a
 * válasz előtt kiírja. WebSocket sincs, a felület lekérdezéssel frissül.
 */
const IS_SERVERLESS = Boolean(process.env.VERCEL);
const server = http.createServer(app);

/* ==========================================================================
 * Segédfüggvények
 * ======================================================================== */

type AsyncHandler = (req: Request, res: Response) => Promise<unknown>;

/** Az async végpontok hibáit egységesen kezeli (különben a kérés megállna). */
function wrap(handler: AsyncHandler) {
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res).catch((err) => {
      console.error(`Hiba a(z) ${req.method} ${req.path} kérésnél:`, err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Váratlan szerverhiba. Próbálja újra!' });
      }
      next();
    });
  };
}

function extractBearerToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return undefined;
  return authHeader.slice(7).trim();
}

function str(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  return fallback;
}

function num(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

interface ParentContext {
  index: FamiliesIndex;
  family: FamilyRecord;
}

/**
 * Szülői hitelesítés: a munkamenet-jegy magában hordozza, MELYIK családhoz
 * tartozik. Így egy család szülője sosem lát más család adataiba.
 */
async function requireParent(req: Request, res: Response): Promise<ParentContext | null> {
  const index = await loadIndex();
  const slug = familySlugFromToken(index, extractBearerToken(req));
  if (!slug) {
    res.status(401).json({ error: 'Szülői PIN hitelesítés szükséges.' });
    return null;
  }
  const family = await loadFamily(slug);
  if (!family) {
    res.status(401).json({ error: 'A családi fiók nem található. Lépjen be újra.' });
    return null;
  }
  if (family.disabled) {
    res.status(403).json({ error: 'Ez a családi fiók le van tiltva.' });
    return null;
  }
  expireLocksIfNeeded(family);
  return { index, family };
}

async function requireAdmin(req: Request, res: Response): Promise<FamiliesIndex | null> {
  const index = await loadIndex();
  if (!isAdminToken(index, extractBearerToken(req))) {
    res.status(401).json({ error: 'Admin bejelentkezés szükséges.' });
    return null;
  }
  return index;
}

function resolvePublicServerUrl(req: Request): string {
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim();
  const safeHost = /^[a-zA-Z0-9.:-]+$/.test(rawHost) ? rawHost : '';
  const isLocalHost =
    !safeHost ||
    safeHost.startsWith('localhost') ||
    safeHost.startsWith('127.0.0.1') ||
    safeHost.startsWith('0.0.0.0');

  if (!isLocalHost) {
    const protoHeader = String(req.headers['x-forwarded-proto'] || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const proto = protoHeader === 'https' || safeHost.endsWith('.run.app') ? 'https' : 'http';
    return `${proto}://${safeHost}`;
  }

  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && envUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }

  if (safeHost) {
    const protoHeader = String(req.headers['x-forwarded-proto'] || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    return `${protoHeader === 'https' ? 'https' : 'http'}://${safeHost}`;
  }
  return `http://localhost:${PORT}`;
}

/* ==========================================================================
 * Állapot és családok
 * ======================================================================== */

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: 'GyerekZár',
    version: ANDROID_APK_VERSION.versionName,
    multiFamily: true,
    // Hogy egy pillantásra látszódjon, hova ment az adat (titkot nem árul el).
    storage: remoteStorageEnabled ? 'supabase' : 'file',
    storageTable: remoteStorageEnabled ? storageTableName : null,
    deployment: process.env.VERCEL_ENV || 'local',
    adminConfigured: isAdminConfigured(),
    serverTime: Date.now(),
  });
});

/** Egy család nyilvános adatai a /cs/<slug> oldal betöltéséhez. */
app.get(
  '/api/families/:slug',
  wrap(async (req, res) => {
    const family = await loadFamily(String(req.params.slug));
    if (!family) {
      res.status(404).json({ error: 'Ilyen címen nincs család. Ellenőrizze a linket!' });
      return;
    }
    res.json({
      slug: family.slug,
      name: family.name,
      parentName: family.parent?.name || '',
      pinConfigured: isPinConfigured(family),
      disabled: family.disabled === true,
    });
  })
);

/** Új család regisztrálása. */
app.post(
  '/api/families',
  wrap(async (req, res) => {
    const result = await createFamily({
      familyName: str(req.body?.familyName),
      parentName: str(req.body?.parentName),
      pin: str(req.body?.pin),
      email: str(req.body?.email),
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    const index = await loadIndex();
    res.status(201).json({
      slug: result.family.slug,
      name: result.family.name,
      familyUrl: `${resolvePublicServerUrl(req)}/cs/${result.family.slug}`,
      token: createSessionToken(index, result.family.slug),
    });
  })
);

app.get(
  '/api/auth/status',
  wrap(async (req, res) => {
    const index = await loadIndex();
    const token = extractBearerToken(req);
    const tokenSlug = familySlugFromToken(index, token);
    const requestedSlug = str(req.query.family) || tokenSlug || '';
    const family = requestedSlug ? await loadFamily(requestedSlug) : null;

    res.json({
      multiFamily: true,
      // Vercelen nincs WebSocket: a böngésző lekérdezéssel frissít.
      realtime: false,
      adminConfigured: isAdminConfigured(),
      familyCount: index.families.length,
      family: family
        ? {
            slug: family.slug,
            name: family.name,
            disabled: family.disabled === true,
          }
        : null,
      pinConfigured: family ? isPinConfigured(family) : false,
      usingEnvOverride: Boolean(family?.legacy) && isEnvPinActive(),
      authenticated: Boolean(family && tokenSlug === family.slug && !family.disabled),
      parent: family && tokenSlug === family.slug ? family.parent : null,
      serverUrl: resolvePublicServerUrl(req),
      apkDownloadUrl: getApkDownloadUrl(),
      latestApkVersionCode: ANDROID_APK_VERSION.versionCode,
      latestApkVersionName: ANDROID_APK_VERSION.versionName,
    });
  })
);

/**
 * PIN beállítása olyan családnál, amelynek még nincs sajátja. Ez gyakorlatilag
 * csak az átköltöztetett, eredeti családnál fordulhat elő; az új családok a
 * regisztrációkor adják meg a PIN-t.
 */
app.post(
  '/api/auth/setup-pin',
  wrap(async (req, res) => {
    const slug = str(req.body?.family) || str(req.body?.slug);
    const family = await loadFamily(slug);
    if (!family) {
      res.status(404).json({ error: 'Ilyen címen nincs család. Ellenőrizze a linket!' });
      return;
    }
    if (family.disabled) {
      res.status(403).json({ error: 'Ez a családi fiók le van tiltva.' });
      return;
    }
    const result = setupInitialParentAndPin(family, {
      pin: str(req.body?.pin),
      name: str(req.body?.name) || undefined,
      email: str(req.body?.email) || undefined,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    const index = await loadIndex();
    await saveFamilyAndIndex(family, index);
    res.status(201).json({ token: createSessionToken(index, family.slug), slug: family.slug });
  })
);

app.post(
  '/api/auth/login',
  wrap(async (req, res) => {
    const slug = str(req.body?.family) || str(req.body?.slug);
    const family = await loadFamily(slug);
    if (!family) {
      res.status(404).json({ error: 'Ilyen címen nincs család. Ellenőrizze a linket!' });
      return;
    }
    if (family.disabled) {
      res.status(403).json({ error: 'Ez a családi fiók le van tiltva.' });
      return;
    }
    if (!isPinConfigured(family)) {
      res.status(400).json({ error: 'Ehhez a családhoz még nincs PIN-kód beállítva.' });
      return;
    }
    if (!verifyParentPin(family, str(req.body?.pin).trim())) {
      res.status(401).json({ error: 'Hibás szülői PIN-kód.' });
      return;
    }
    const index = await loadIndex();
    res.json({ token: createSessionToken(index, family.slug), slug: family.slug });
  })
);

app.post(
  '/api/pin/change',
  wrap(async (req, res) => {
    const ctx = await requireParent(req, res);
    if (!ctx) return;
    const result = changeParentPin(
      ctx.family,
      str(req.body?.currentPin).trim(),
      str(req.body?.newPin).trim()
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    await saveFamily(ctx.family);
    res.json({ ok: true });
  })
);

/* ==========================================================================
 * A gyerek telefonja (ezek a végpontok a régi APK-kkal is működnek)
 * ======================================================================== */

/**
 * A telefon csak a párosító kódot ismeri, a családot nem — ezért a kódból
 * keressük meg a családot. A kódok globálisan egyediek.
 */
async function familyForDeviceRequest(
  pairingCode: string | undefined,
  familySlug: string | undefined
): Promise<FamilyRecord | null> {
  if (pairingCode && pairingCode.replace(/\D/g, '')) {
    const hit = await resolveFamilyByPairingCode(pairingCode);
    return hit ? hit.family : null;
  }
  if (familySlug) {
    return loadFamily(familySlug);
  }
  return null;
}

app.get(
  '/api/device/single',
  wrap(async (req, res) => {
    const pairingCode = req.query.pairingCode !== undefined ? str(req.query.pairingCode) : undefined;
    const deviceId = req.query.deviceId !== undefined ? str(req.query.deviceId) : undefined;
    const family = await familyForDeviceRequest(pairingCode, str(req.query.family) || undefined);
    if (!family || family.disabled) {
      res.status(404).json({ error: 'Készülék nem található.' });
      return;
    }
    const device = findDevice(family, deviceId, pairingCode);
    if (!device) {
      res.status(404).json({ error: 'Készülék nem található.' });
      return;
    }
    res.json(device);
  })
);

app.post(
  '/api/device/pair',
  wrap(async (req, res) => {
    const pairingCode = str(req.body?.pairingCode);
    const family = await familyForDeviceRequest(pairingCode, undefined);
    if (!family) {
      res.status(400).json({
        error: 'Érvénytelen párosító kód. Ellenőrizze a szülői felületen látható kódot.',
      });
      return;
    }
    if (family.disabled) {
      res.status(403).json({ error: 'Ez a családi fiók le van tiltva.' });
      return;
    }
    const result = pairChildDeviceByCode(
      family,
      pairingCode,
      str(req.body?.deviceModel) || undefined,
      num(req.body?.appVersionCode) ?? null,
      str(req.body?.appVersionName) || null
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    await saveFamilyAndIndex(family);
    res.json({
      device: result.device,
      snapshot: { parent: null, devices: [result.device], serverTime: Date.now() },
    });
  })
);

app.post(
  '/api/device/tick',
  wrap(async (req, res) => {
    const pairingCode = req.body?.pairingCode !== undefined ? str(req.body.pairingCode) : undefined;
    const deviceId = req.body?.deviceId !== undefined ? str(req.body.deviceId) : undefined;
    const family = await familyForDeviceRequest(pairingCode, str(req.body?.family) || undefined);
    if (!family || family.disabled) {
      res.status(404).json({ error: 'Készülék nem található.' });
      return;
    }
    const rawMinutes = num(req.body?.minutes);
    const minutes = rawMinutes === undefined ? 0 : Math.max(0, Math.min(30, Math.round(rawMinutes)));
    const result = recordChildHeartbeat(
      family,
      deviceId,
      pairingCode,
      minutes,
      str(req.body?.packageName).trim() || undefined,
      num(req.body?.appVersionCode) ?? null,
      str(req.body?.appVersionName) || null
    );
    if (!result) {
      res.status(404).json({ error: 'Készülék nem található.' });
      return;
    }
    await saveFamilyAndIndex(family);
    res.json({
      allowed: result.allowed,
      blockReason: result.blockReason,
      device: result.device,
      snapshot: { parent: null, devices: [result.device], serverTime: Date.now() },
    });
  })
);

app.post(
  '/api/device/child-unlock',
  wrap(async (req, res) => {
    const pairingCode = req.body?.pairingCode !== undefined ? str(req.body.pairingCode) : undefined;
    const deviceId = str(req.body?.deviceId) || undefined;
    const family = await familyForDeviceRequest(pairingCode, str(req.body?.family) || undefined);
    if (!family || family.disabled) {
      res.status(404).json({ error: 'Készülék nem található.' });
      return;
    }
    if (!verifyParentPin(family, str(req.body?.pin).trim())) {
      res.status(401).json({ error: 'Hibás szülői PIN-kód.' });
      return;
    }
    const target = findDevice(family, deviceId, pairingCode);
    if (!target) {
      res.status(404).json({ error: 'Készülék nem található.' });
      return;
    }
    clearRemoteLockForDevice(family, target.id, 'child_pin');
    await saveFamily(family);
    const snapshot = getFamilyPolicySnapshot(family);
    const updatedDevice = snapshot.devices.find((d) => d.id === target.id);
    res.json({
      ok: true,
      snapshot: {
        parent: null,
        devices: updatedDevice ? [updatedDevice] : [],
        serverTime: snapshot.serverTime,
      },
    });
  })
);

/* ==========================================================================
 * Szülői vezérlőpult (család szerint elkülönítve)
 * ======================================================================== */

app.get(
  '/api/device/state',
  wrap(async (req, res) => {
    const ctx = await requireParent(req, res);
    if (!ctx) return;
    res.json(getFamilyPolicySnapshot(ctx.family));
  })
);

app.post(
  '/api/devices',
  wrap(async (req, res) => {
    const ctx = await requireParent(req, res);
    if (!ctx) return;
    const result = await addChildDevice(ctx.family, {
      childName: str(req.body?.childName),
      deviceName: str(req.body?.deviceName),
      deviceModel: str(req.body?.deviceModel) || undefined,
      dailyScreenTimeLimitMinutes: num(req.body?.dailyScreenTimeLimitMinutes),
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({
      device: result.device,
      snapshot: getFamilyPolicySnapshot(ctx.family),
    });
  })
);

app.delete(
  '/api/devices/:deviceId',
  wrap(async (req, res) => {
    const ctx = await requireParent(req, res);
    if (!ctx) return;
    const result = await deleteChildDevice(ctx.family, String(req.params.deviceId));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json(getFamilyPolicySnapshot(ctx.family));
  })
);

app.post(
  '/api/remote-lock',
  wrap(async (req, res) => {
    const ctx = await requireParent(req, res);
    if (!ctx) return;
    const deviceId = str(req.body?.deviceId) || 'ALL';
    const rawDuration = req.body?.durationMinutes;
    const durationMinutes =
      rawDuration === null || rawDuration === 0 || rawDuration === undefined
        ? null
        : Number(rawDuration);
    const ok = setRemoteLockForDevice(
      ctx.family,
      deviceId,
      durationMinutes !== null && Number.isFinite(durationMinutes) ? durationMinutes : null,
      str(req.body?.reason) || undefined
    );
    if (!ok) {
      res.status(404).json({ error: 'Készülék nem található.' });
      return;
    }
    await saveFamily(ctx.family);
    res.json(getFamilyPolicySnapshot(ctx.family));
  })
);

app.post(
  '/api/remote-unlock',
  wrap(async (req, res) => {
    const ctx = await requireParent(req, res);
    if (!ctx) return;
    const ok = clearRemoteLockForDevice(ctx.family, str(req.body?.deviceId) || 'ALL', 'parent');
    if (!ok) {
      res.status(404).json({ error: 'Készülék nem található.' });
      return;
    }
    await saveFamily(ctx.family);
    res.json(getFamilyPolicySnapshot(ctx.family));
  })
);

app.put(
  '/api/devices/:deviceId/rules',
  wrap(async (req, res) => {
    const ctx = await requireParent(req, res);
    if (!ctx) return;
    const ok = updateScheduleForDevice(ctx.family, String(req.params.deviceId), {
      childName: req.body?.childName,
      deviceName: req.body?.deviceName,
      dailyScreenTimeLimitMinutes: req.body?.dailyScreenTimeLimitMinutes,
      usedScreenTimeTodayMinutes: req.body?.usedScreenTimeTodayMinutes,
      weekendLimitEnabled: req.body?.weekendLimitEnabled,
      weekendDailyScreenTimeLimitMinutes: req.body?.weekendDailyScreenTimeLimitMinutes,
      emergencyContacts: req.body?.emergencyContacts,
      allowDialerWhenLocked: req.body?.allowDialerWhenLocked,
      bedtimeEnabled: req.body?.bedtimeEnabled,
      bedtimeStart: req.body?.bedtimeStart,
      bedtimeEnd: req.body?.bedtimeEnd,
      defaultLockDurationMinutes: req.body?.defaultLockDurationMinutes,
      lockReason: req.body?.lockReason,
    });
    if (!ok) {
      res.status(404).json({ error: 'Készülék nem található.' });
      return;
    }
    await saveFamilyAndIndex(ctx.family, ctx.index);
    res.json(getFamilyPolicySnapshot(ctx.family));
  })
);

app.post(
  '/api/devices/:deviceId/reset-usage',
  wrap(async (req, res) => {
    const ctx = await requireParent(req, res);
    if (!ctx) return;
    if (!resetDailyUsageCounters(ctx.family, String(req.params.deviceId))) {
      res.status(404).json({ error: 'Készülék nem található.' });
      return;
    }
    await saveFamily(ctx.family);
    res.json(getFamilyPolicySnapshot(ctx.family));
  })
);

app.put(
  '/api/devices/:deviceId/apps/:appId',
  wrap(async (req, res) => {
    const ctx = await requireParent(req, res);
    if (!ctx) return;
    const ok = updateAppRuleForDevice(
      ctx.family,
      String(req.params.deviceId),
      String(req.params.appId),
      {
        status: req.body?.status as AppFilterStatus | undefined,
        dailyLimitMinutes: num(req.body?.dailyLimitMinutes),
      }
    );
    if (!ok) {
      res.status(404).json({ error: 'Az alkalmazás vagy készülék nem található.' });
      return;
    }
    await saveFamily(ctx.family);
    res.json(getFamilyPolicySnapshot(ctx.family));
  })
);

app.post(
  '/api/devices/:deviceId/apps',
  wrap(async (req, res) => {
    const ctx = await requireParent(req, res);
    if (!ctx) return;
    const result = addAppRuleForDevice(ctx.family, String(req.params.deviceId), {
      appName: str(req.body?.appName),
      packageName: str(req.body?.packageName),
      category: (req.body?.category as AppCategory) || 'Egyéb',
      status: (req.body?.status as AppFilterStatus) || 'blocked',
      dailyLimitMinutes: Number(req.body?.dailyLimitMinutes || 30),
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    await saveFamily(ctx.family);
    res.status(201).json(getFamilyPolicySnapshot(ctx.family));
  })
);

app.delete(
  '/api/devices/:deviceId/apps/:appId',
  wrap(async (req, res) => {
    const ctx = await requireParent(req, res);
    if (!ctx) return;
    const ok = deleteAppRuleForDevice(
      ctx.family,
      String(req.params.deviceId),
      String(req.params.appId)
    );
    if (!ok) {
      res.status(404).json({ error: 'Az alkalmazás vagy készülék nem található.' });
      return;
    }
    await saveFamily(ctx.family);
    res.json(getFamilyPolicySnapshot(ctx.family));
  })
);

/* ==========================================================================
 * Hibabejelentés
 * ======================================================================== */

const MAX_SCREENSHOT_BYTES = 2_500_000;

function sanitizeScreenshot(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, error: 'Érvénytelen képernyőkép.' };
  if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(raw)) {
    return { ok: false, error: 'A képernyőkép formátuma nem megfelelő (PNG vagy JPG legyen).' };
  }
  if (raw.length > MAX_SCREENSHOT_BYTES) {
    return { ok: false, error: 'A képernyőkép túl nagy. Próbálja kisebb képpel!' };
  }
  return { ok: true, value: raw };
}

app.get('/api/bug-report/config', (_req: Request, res: Response) => {
  res.json({
    emailConfigured: bugReportEmailConfigured(),
    recipient: bugReportRecipient(),
  });
});

app.post(
  '/api/bug-report',
  wrap(async (req, res) => {
    const ctx = await requireParent(req, res);
    if (!ctx) return;

    const message = str(req.body?.message).trim();
    if (message.length < 10) {
      res.status(400).json({ error: 'Írjon le legalább néhány szót a hibáról (min. 10 karakter).' });
      return;
    }
    const screenshot = sanitizeScreenshot(req.body?.screenshot);
    if (!screenshot.ok) {
      res.status(400).json({ error: screenshot.error });
      return;
    }

    const device = ctx.family.devices[0];
    const clientDiagnostics =
      req.body?.diagnostics && typeof req.body.diagnostics === 'object'
        ? (req.body.diagnostics as Record<string, unknown>)
        : {};

    // Automatikus diagnosztika: mi az, amit a szülőnek nem kell begépelnie.
    const diagnostics: Record<string, unknown> = {
      'Szülői oldal verzió': ANDROID_APK_VERSION.versionName,
      'Szerver': resolvePublicServerUrl(req),
      'Család linkje': `/cs/${ctx.family.slug}`,
      'Készülékek száma': ctx.family.devices.length,
      'Utolsó jelzés': device?.lastHeartbeatAt
        ? new Date(device.lastHeartbeatAt).toISOString()
        : 'nincs',
      'Telefonos app verzió': ctx.family.devices
        .map((d) => `${d.deviceName}: ${d.appVersionName || '?'} (${d.appVersionCode ?? '?'})`)
        .join(' | '),
      'Aktuális beállítások': ctx.family.devices.map((d) => ({
        keszulek: d.deviceName,
        parositva: d.paired,
        napiLimitPerc: d.schedule.dailyScreenTimeLimitMinutes,
        hetvegiLimitPerc: d.schedule.weekendLimitEnabled
          ? d.schedule.weekendDailyScreenTimeLimitMinutes
          : null,
        pihenoido: d.schedule.bedtimeEnabled
          ? `${d.schedule.bedtimeStart}-${d.schedule.bedtimeEnd}`
          : 'kikapcsolva',
        zarolva: d.remoteLock.isLocked,
        tiltottAppok: d.apps.filter((a) => a.status === 'blocked').length,
        limitaltAppok: d.apps.filter((a) => a.status === 'limited').length,
      })),
      ...clientDiagnostics,
    };

    const emailStatus = await sendBugReportEmail({
      familyName: ctx.family.name,
      familySlug: ctx.family.slug,
      parentName: ctx.family.parent?.name || '',
      parentEmail: ctx.family.parent?.email || '',
      message,
      screenshot: screenshot.value,
      diagnostics,
    });

    const saved = await saveBugReport({
      family: ctx.family,
      message,
      screenshot: screenshot.value,
      diagnostics,
      emailStatus,
    });

    res.status(201).json({
      ok: true,
      id: saved.id,
      emailStatus,
      recipient: bugReportRecipient(),
    });
  })
);

/* ==========================================================================
 * Admin felület (csak a regisztrációkat kezeli)
 * ======================================================================== */

app.post(
  '/api/admin/login',
  wrap(async (req, res) => {
    if (!isAdminConfigured()) {
      res.status(503).json({
        error:
          'Az admin jelszó nincs beállítva a szerveren (ADMIN_PASSWORD környezeti változó).',
      });
      return;
    }
    if (!verifyAdminPassword(str(req.body?.password))) {
      res.status(401).json({ error: 'Hibás admin jelszó.' });
      return;
    }
    const index = await loadIndex();
    res.json({ token: createAdminToken(index) });
  })
);

app.get(
  '/api/admin/families',
  wrap(async (req, res) => {
    const index = await requireAdmin(req, res);
    if (!index) return;
    res.json({
      serverUrl: resolvePublicServerUrl(req),
      families: [...index.families].sort((a, b) => b.createdAt - a.createdAt),
      storage: remoteStorageEnabled ? 'supabase' : 'file',
      emailConfigured: bugReportEmailConfigured(),
      bugReportRecipient: bugReportRecipient(),
    });
  })
);

app.post(
  '/api/admin/families/:slug/disabled',
  wrap(async (req, res) => {
    const index = await requireAdmin(req, res);
    if (!index) return;
    const result = await setFamilyDisabled(String(req.params.slug), req.body?.disabled === true);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    const fresh = await loadIndex();
    res.json({ ok: true, families: fresh.families });
  })
);

app.delete(
  '/api/admin/families/:slug',
  wrap(async (req, res) => {
    const index = await requireAdmin(req, res);
    if (!index) return;
    const result = await deleteFamily(String(req.params.slug));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    const fresh = await loadIndex();
    res.json({ ok: true, families: fresh.families });
  })
);

app.get(
  '/api/admin/bug-reports',
  wrap(async (req, res) => {
    const index = await requireAdmin(req, res);
    if (!index) return;
    res.json({ reports: index.bugReports });
  })
);

app.get(
  '/api/admin/bug-reports/:id',
  wrap(async (req, res) => {
    const index = await requireAdmin(req, res);
    if (!index) return;
    const report = await loadBugReport(String(req.params.id));
    if (!report) {
      res.status(404).json({ error: 'A bejelentés nem található.' });
      return;
    }
    res.json(report);
  })
);

app.delete(
  '/api/admin/bug-reports/:id',
  wrap(async (req, res) => {
    const index = await requireAdmin(req, res);
    if (!index) return;
    await deleteBugReport(String(req.params.id));
    const fresh = await loadIndex();
    res.json({ ok: true, reports: fresh.bugReports });
  })
);

/* ==========================================================================
 * Android projekt és telepítési útmutató
 * ======================================================================== */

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

app.put('/api/apk-config', (_req: Request, res: Response) => {
  res.status(403).json({ error: 'Az APK letöltési linkje rögzítve van, nem módosítható.' });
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
  res.setHeader('Content-Disposition', 'attachment; filename="GyerekZar-Telepitesi-Utmutato.txt"');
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

/* ==========================================================================
 * Indítás (helyi futtatáshoz; Vercelen a platform hívja az appot)
 * ======================================================================== */

async function startServer(): Promise<void> {
  if (!remoteStorageEnabled) {
    console.log(
      'Felhős tároló nincs beállítva (SUPABASE_URL / SUPABASE_SERVICE_KEY) - a beállítások helyi fájlokba mentődnek.'
    );
  }
  // A családok jegyzéke (és szükség esetén a régi sor átköltöztetése).
  const index = await loadIndex();
  console.log(`Nyilvántartott családok: ${index.families.length}`);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'A kért API végpont nem található.' });
        return;
      }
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
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server, path: '/vite-hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`GyerekZár szerver fut: http://localhost:${PORT}`);
  });
}

if (!IS_SERVERLESS) {
  startServer().catch((err) => {
    console.error('Szerver indítási hiba:', err);
    process.exit(1);
  });
}

export { app };
export default app;
