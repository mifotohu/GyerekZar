import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppCategory,
  AppFilterStatus,
  AppRule,
  AuditEvent,
  ChildDevice,
  FamilyPolicySnapshot,
  ParentProfile,
  ScheduleRule,
} from '../src/types/parental.ts';

interface StoredState {
  pinHash: string | null;
  parent: ParentProfile | null;
  apkDownloadUrl?: string | null;
  sessionSecret?: string;
  lastUsageDate?: string;
  devices: ChildDevice[];
}

const DATA_DIR = process.env.DATA_DIR?.trim()
  ? path.resolve(process.env.DATA_DIR.trim())
  : path.resolve(process.cwd(), '.data');
const STATE_FILE = path.join(DATA_DIR, 'gyerekzar-state.json');

/* --------------------------------------------------------------------------
 * Tartós tárolás felhős adatbázisban (opcionális)
 *
 * Az ingyenes tárhelyeken (Render, Koyeb stb.) a szerver fájlrendszere minden
 * újraindításkor kiürül - ilyenkor elveszne a párosítás, a PIN és minden
 * szabály. Ezért ha meg van adva a SUPABASE_URL és a SUPABASE_SERVICE_KEY,
 * a teljes állapotot egy adatbázistáblába is elmentjük, és induláskor onnan
 * töltjük vissza. Ha nincs megadva, minden ugyanúgy működik, mint eddig
 * (csak helyi fájlba ment).
 * ------------------------------------------------------------------------ */

const REMOTE_BASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const REMOTE_KEY = (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_KEY || '').trim();
const REMOTE_TABLE = (process.env.SUPABASE_STATE_TABLE || 'gyerekzar_state').trim();
const REMOTE_ROW_ID = (process.env.SUPABASE_STATE_ROW || 'main').trim();

export const remoteStorageEnabled = Boolean(REMOTE_BASE_URL && REMOTE_KEY);

let remoteReady = false;
let remoteBackupTimer: ReturnType<typeof setTimeout> | null = null;
let remoteWriteChain: Promise<void> = Promise.resolve();
let remoteDirty = false;

function remoteHeaders(): Record<string, string> {
  return {
    apikey: REMOTE_KEY,
    Authorization: `Bearer ${REMOTE_KEY}`,
    'Content-Type': 'application/json',
  };
}

async function writeRemoteStateNow(): Promise<void> {
  try {
    const res = await fetch(`${REMOTE_BASE_URL}/rest/v1/${REMOTE_TABLE}`, {
      method: 'POST',
      headers: {
        ...remoteHeaders(),
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify([{ id: REMOTE_ROW_ID, data: state }]),
    });
    if (!res.ok) {
      console.error(
        `Felhős mentés sikertelen (HTTP ${res.status}): ${(await res.text()).slice(0, 300)}`
      );
    }
  } catch (err) {
    console.error('Felhős mentés hiba:', err instanceof Error ? err.message : err);
  }
}

/** A mentések egymás után futnak, hogy ne írják felül egymást. */
function pushRemoteState(): Promise<void> {
  if (!remoteStorageEnabled) return Promise.resolve();
  remoteDirty = false;
  remoteWriteChain = remoteWriteChain.catch(() => {}).then(() => writeRemoteStateNow());
  return remoteWriteChain;
}

function scheduleRemoteBackup(): void {
  if (!remoteStorageEnabled || !remoteReady) return;
  remoteDirty = true;
  if (remoteBackupTimer) return;
  remoteBackupTimer = setTimeout(() => {
    remoteBackupTimer = null;
    void pushRemoteState();
  }, 1500);
}

/**
 * Megvárja, amíg a legutóbbi módosítás tényleg kiírásra kerül a felhőbe.
 * Szerver nélküli (Vercel) környezetben ez kötelező a válasz elküldése előtt,
 * mert a függvény a válasz után bármikor leállhat.
 */
export async function flushRemoteState(): Promise<void> {
  if (!remoteStorageEnabled) return;
  if (remoteBackupTimer) {
    clearTimeout(remoteBackupTimer);
    remoteBackupTimer = null;
  }
  if (remoteDirty) {
    await pushRemoteState();
  } else {
    await remoteWriteChain.catch(() => {});
  }
}

/**
 * Újratölti az állapotot a felhőből. Szerver nélküli környezetben minden
 * kérés előtt lefut, mert két párhuzamos példány másképp láthatná az adatokat.
 */
export async function refreshStateFromRemote(): Promise<void> {
  if (!remoteStorageEnabled) return;
  await remoteWriteChain.catch(() => {});
  await restoreStateFromRemote({ quiet: true });
}

/**
 * Induláskor visszatölti az állapotot a felhős adatbázisból.
 * A szerver ezt megvárja, mielőtt fogadni kezdi a kéréseket.
 */
export async function restoreStateFromRemote(
  options?: { quiet?: boolean }
): Promise<'restored' | 'seeded' | 'disabled' | 'failed'> {
  const quiet = options?.quiet === true;
  if (!remoteStorageEnabled) {
    remoteReady = true;
    return 'disabled';
  }
  try {
    const url =
      `${REMOTE_BASE_URL}/rest/v1/${REMOTE_TABLE}` +
      `?id=eq.${encodeURIComponent(REMOTE_ROW_ID)}&select=data&limit=1`;
    const res = await fetch(url, { headers: remoteHeaders() });
    if (!res.ok) {
      console.error(
        `Felhős betöltés sikertelen (HTTP ${res.status}): ${(await res.text()).slice(0, 300)}`
      );
      remoteReady = true;
      return 'failed';
    }
    const rows = (await res.json()) as Array<{ data?: Partial<StoredState> }>;
    const remote = rows?.[0]?.data;

    if (remote && Array.isArray(remote.devices) && remote.devices.length > 0) {
      const devices = remote.devices as ChildDevice[];
      mergeCatalogIntoDevices(devices);
      state.pinHash = remote.pinHash ?? null;
      state.parent = remote.parent ?? null;
      state.apkDownloadUrl = remote.apkDownloadUrl ?? null;
      state.sessionSecret = remote.sessionSecret;
      state.lastUsageDate = remote.lastUsageDate;
      state.devices = devices;
      remoteReady = true;
      remoteDirty = false;
      if (!quiet) {
        console.log(
          `Beállítások visszatöltve a felhős tárolóból (${state.devices.length} készülék).`
        );
      }
      return 'restored';
    }

    remoteReady = true;
    await pushRemoteState();
    if (!quiet) {
      console.log('Felhős tároló feltöltve a jelenlegi beállításokkal.');
    }
    return 'seeded';
  } catch (err) {
    console.error('Felhős betöltés hiba:', err instanceof Error ? err.message : err);
    remoteReady = true;
    return 'failed';
  }
}

interface DefaultAppTemplate {
  packageName: string;
  appName: string;
  category: AppCategory;
  teenStatus: AppFilterStatus;
  kidStatus: AppFilterStatus;
  dailyLimitMinutes: number;
}

const POPULAR_APPS_CATALOG: DefaultAppTemplate[] = [
  {
    packageName: 'com.viber.voip',
    appName: 'Viber',
    category: 'Kommunikáció',
    teenStatus: 'allowed',
    kidStatus: 'allowed',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.whatsapp',
    appName: 'WhatsApp',
    category: 'Kommunikáció',
    teenStatus: 'allowed',
    kidStatus: 'allowed',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.facebook.orca',
    appName: 'Messenger',
    category: 'Kommunikáció',
    teenStatus: 'allowed',
    kidStatus: 'blocked',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.discord',
    appName: 'Discord',
    category: 'Kommunikáció',
    teenStatus: 'limited',
    kidStatus: 'blocked',
    dailyLimitMinutes: 45,
  },
  {
    packageName: 'com.facebook.katana',
    appName: 'Facebook',
    category: 'Közösségi',
    teenStatus: 'blocked',
    kidStatus: 'blocked',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.instagram.android',
    appName: 'Instagram',
    category: 'Közösségi',
    teenStatus: 'limited',
    kidStatus: 'blocked',
    dailyLimitMinutes: 30,
  },
  {
    packageName: 'com.instagram.barcelona',
    appName: 'Threads',
    category: 'Közösségi',
    teenStatus: 'blocked',
    kidStatus: 'blocked',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.pinterest',
    appName: 'Pinterest',
    category: 'Közösségi',
    teenStatus: 'allowed',
    kidStatus: 'allowed',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.zhiliaoapp.musically',
    appName: 'TikTok',
    category: 'Közösségi',
    teenStatus: 'blocked',
    kidStatus: 'blocked',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.snapchat.android',
    appName: 'Snapchat',
    category: 'Közösségi',
    teenStatus: 'blocked',
    kidStatus: 'blocked',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.google.android.youtube',
    appName: 'YouTube',
    category: 'Videó',
    teenStatus: 'limited',
    kidStatus: 'limited',
    dailyLimitMinutes: 45,
  },
  {
    packageName: 'com.netflix.mediaclient',
    appName: 'Netflix',
    category: 'Videó',
    teenStatus: 'allowed',
    kidStatus: 'limited',
    dailyLimitMinutes: 60,
  },
  {
    packageName: 'com.spotify.music',
    appName: 'Spotify',
    category: 'Zene',
    teenStatus: 'allowed',
    kidStatus: 'allowed',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.roblox.client',
    appName: 'Roblox',
    category: 'Játék',
    teenStatus: 'limited',
    kidStatus: 'limited',
    dailyLimitMinutes: 30,
  },
  {
    packageName: 'com.supercell.brawlstars',
    appName: 'Brawl Stars',
    category: 'Játék',
    teenStatus: 'blocked',
    kidStatus: 'blocked',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.mojang.minecraftpe',
    appName: 'Minecraft',
    category: 'Játék',
    teenStatus: 'allowed',
    kidStatus: 'limited',
    dailyLimitMinutes: 45,
  },
  {
    packageName: 'com.android.chrome',
    appName: 'Google Chrome',
    category: 'Böngésző',
    teenStatus: 'allowed',
    kidStatus: 'limited',
    dailyLimitMinutes: 40,
  },
  {
    packageName: 'com.duolingo',
    appName: 'Duolingo',
    category: 'Tanulás',
    teenStatus: 'allowed',
    kidStatus: 'allowed',
    dailyLimitMinutes: 0,
  },
];

function cloneDefaultApps(profile: 'teen' | 'kid'): AppRule[] {
  return POPULAR_APPS_CATALOG.map((tpl) => {
    const status = profile === 'kid' ? tpl.kidStatus : tpl.teenStatus;
    return {
      id: `app-${tpl.packageName.split('.').pop()}-${crypto.randomUUID().slice(0, 4)}`,
      packageName: tpl.packageName,
      appName: tpl.appName,
      category: tpl.category,
      status,
      dailyLimitMinutes: status === 'limited' ? tpl.dailyLimitMinutes || 30 : 0,
      usedMinutesToday: 0,
    };
  });
}

function generatePairingCode(): string {
  return String(crypto.randomInt(100000, 999999));
}

function createDefaultState(): StoredState {
  const now = Date.now();
  return {
    pinHash: null,
    parent: null,
    apkDownloadUrl: null,
    devices: [
      {
        id: 'dev-bence',
        pairingCode: '482910',
        childName: 'Bence',
        deviceName: 'Bence Telefonja',
        deviceModel: 'Samsung Galaxy A54',
        androidVersion: 'Android 14',
        paired: false,
        lastHeartbeatAt: now,
        schedule: {
          bedtimeEnabled: true,
          bedtimeStart: '21:00',
          bedtimeEnd: '07:00',
          dailyScreenTimeLimitMinutes: 120,
          usedScreenTimeTodayMinutes: 64,
        },
        remoteLock: {
          isLocked: false,
          lockedAt: null,
          lockUntil: null,
          durationMinutes: null,
          reason: 'Pihenőidő — a szülő távolról zárolta a telefont.',
          defaultLockDurationMinutes: 30,
        },
        apps: cloneDefaultApps('teen'),
        auditLog: [
          {
            id: 'evt-init-1',
            timestamp: now - 3600_000,
            type: 'device_sync',
            message: 'A telefon csatlakozott és átvette a szülői szabályokat.',
          },
          {
            id: 'evt-init-2',
            timestamp: now - 1800_000,
            type: 'app_blocked',
            message: 'A TikTok megnyitását a rendszer megakadályozta.',
          },
        ],
      },
      {
        id: 'dev-lili',
        pairingCode: '739204',
        childName: 'Lili',
        deviceName: 'Lili Telefonja',
        deviceModel: 'Xiaomi Redmi Note 13',
        androidVersion: 'Android 13',
        paired: false,
        lastHeartbeatAt: now - 900_000,
        schedule: {
          bedtimeEnabled: true,
          bedtimeStart: '20:00',
          bedtimeEnd: '07:30',
          dailyScreenTimeLimitMinutes: 90,
          usedScreenTimeTodayMinutes: 35,
        },
        remoteLock: {
          isLocked: false,
          lockedAt: null,
          lockUntil: null,
          durationMinutes: null,
          reason: 'Leckeidő — a telefon ideiglenesen zárolva.',
          defaultLockDurationMinutes: 20,
        },
        apps: cloneDefaultApps('kid'),
        auditLog: [
          {
            id: 'evt-lili-1',
            timestamp: now - 900_000,
            type: 'rule_update',
            message: 'Készülékprofil létrehozva (Összekapcsoló kód: 739204).',
          },
        ],
      },
    ],
  };
}

function mergeCatalogIntoDevices(devices: ChildDevice[]): boolean {
  let updated = false;
  for (const dev of devices) {
    const existingPkgs = new Set(dev.apps.map((a) => a.packageName));
    const removedPkgs = new Set(
      (Array.isArray(dev.removedPackages) ? dev.removedPackages : []).map((p) =>
        String(p).toLowerCase().trim()
      )
    );
    for (const tpl of POPULAR_APPS_CATALOG) {
      // A szülő által törölt alkalmazást soha nem tesszük vissza.
      if (removedPkgs.has(tpl.packageName.toLowerCase().trim())) continue;
      if (!existingPkgs.has(tpl.packageName)) {
        const status = dev.id === 'dev-lili' ? tpl.kidStatus : tpl.teenStatus;
        dev.apps.push({
          id: `app-${tpl.packageName.split('.').pop()}-${crypto.randomUUID().slice(0, 4)}`,
          packageName: tpl.packageName,
          appName: tpl.appName,
          category: tpl.category,
          status,
          dailyLimitMinutes: status === 'limited' ? tpl.dailyLimitMinutes || 30 : 0,
          usedMinutesToday: 0,
        });
        updated = true;
      }
    }
  }
  return updated;
}

function loadState(): StoredState {
  try {
    if (!fs.existsSync(STATE_FILE)) {
      const initial = createDefaultState();
      saveState(initial);
      return initial;
    }
    const raw = fs.readFileSync(STATE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoredState> & {
      deviceName?: string;
    };

    if (!Array.isArray(parsed.devices) || parsed.devices.length === 0) {
      const defaults = createDefaultState();
      const migrated: StoredState = {
        pinHash: parsed.pinHash ?? null,
        parent: parsed.parent ?? null,
        apkDownloadUrl: parsed.apkDownloadUrl ?? null,
        sessionSecret: parsed.sessionSecret,
        lastUsageDate: parsed.lastUsageDate,
        devices: defaults.devices,
      };
      saveState(migrated);
      return migrated;
    }

    const devices = parsed.devices;
    if (mergeCatalogIntoDevices(devices)) {
      const merged: StoredState = {
        pinHash: parsed.pinHash ?? null,
        parent: parsed.parent ?? null,
        apkDownloadUrl: parsed.apkDownloadUrl ?? null,
        sessionSecret: parsed.sessionSecret,
        lastUsageDate: parsed.lastUsageDate,
        devices,
      };
      saveState(merged);
      return merged;
    }

    return {
      pinHash: parsed.pinHash ?? null,
      parent: parsed.parent ?? null,
      apkDownloadUrl: parsed.apkDownloadUrl ?? null,
      sessionSecret: parsed.sessionSecret,
      lastUsageDate: parsed.lastUsageDate,
      devices,
    };
  } catch {
    return createDefaultState();
  }
}

let localWriteWarned = false;

function saveState(next: StoredState): void {
  // Szerver nélküli környezetben (Vercel) a fájlrendszer csak olvasható, ezért
  // a helyi mentés hibája nem állíthatja meg a szervert: ott a felhős tároló ment.
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(next, null, 2), 'utf-8');
  } catch (err) {
    if (!localWriteWarned) {
      localWriteWarned = true;
      console.warn(
        `Helyi mentés nem lehetséges (${err instanceof Error ? err.message : err}).` +
          (remoteStorageEnabled ? ' A felhős tároló aktív, ez rendben van.' : '')
      );
    }
  }
  scheduleRemoteBackup();
}

const state: StoredState = loadState();



function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  if (!state.sessionSecret || state.sessionSecret.length < 32) {
    state.sessionSecret = crypto.randomBytes(32).toString('hex');
    saveState(state);
  }
  return state.sessionSecret;
}

function appendDeviceAudit(
  device: ChildDevice,
  type: AuditEvent['type'],
  message: string
): void {
  device.auditLog.unshift({
    id: `evt-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: Date.now(),
    type,
    message,
  });
  if (device.auditLog.length > 40) {
    device.auditLog.length = 40;
  }
}

function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPinHash(pin: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(pin, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function isEnvPinActive(): boolean {
  const val = process.env.PARENT_PIN?.trim() ?? '';
  return /^\d{4,8}$/.test(val);
}

export function isPinConfigured(): boolean {
  return Boolean(state.pinHash);
}

export function getParentProfile(): ParentProfile | null {
  return state.parent ? { ...state.parent } : null;
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,8}$/.test(pin);
}

export function setupInitialParentAndPin(input: {
  pin: string;
  name?: string;
  email?: string;
}): { ok: true } | { ok: false; status: number; error: string } {
  if (state.pinHash) {
    return {
      ok: false,
      status: 409,
      error: 'A szülői fiók és PIN-kód már regisztrálva van. Lépjen be a PIN-kódjával.',
    };
  }
  if (!isValidPinFormat(input.pin)) {
    return { ok: false, status: 400, error: 'A PIN-kódnak 4–8 számjegyből kell állnia.' };
  }

  const cleanName = (input.name || '').trim().slice(0, 60) || 'Szülő';
  const cleanEmail = (input.email || '').trim().slice(0, 100);

  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, status: 400, error: 'Kérjük, adjon meg érvényes e-mail címet.' };
  }

  state.pinHash = hashPin(input.pin);
  state.parent = {
    name: cleanName,
    email: cleanEmail,
  };
  if (state.devices[0]) {
    appendDeviceAudit(
      state.devices[0],
      'pin_change',
      `Szülői fiók regisztrálva (${cleanName}) és PIN-kód beállítva.`
    );
  }
  saveState(state);
  return { ok: true };
}

export function verifyParentPin(pin: string): boolean {
  if (state.pinHash && verifyPinHash(pin, state.pinHash)) {
    return true;
  }
  if (isEnvPinActive()) {
    const envPin = process.env.PARENT_PIN!.trim();
    const a = Buffer.from(pin, 'utf-8');
    const b = Buffer.from(envPin, 'utf-8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return true;
    }
  }
  return false;
}

export function changeParentPin(
  currentPin: string,
  newPin: string
): { ok: true } | { ok: false; status: number; error: string } {
  if (!verifyParentPin(currentPin)) {
    return { ok: false, status: 401, error: 'A jelenlegi PIN-kód hibás.' };
  }
  if (!isValidPinFormat(newPin)) {
    return { ok: false, status: 400, error: 'Az új PIN-kódnak 4–8 számjegyből kell állnia.' };
  }
  state.pinHash = hashPin(newPin);
  if (state.devices[0]) {
    appendDeviceAudit(state.devices[0], 'pin_change', 'A szülői PIN-kód megváltoztatva.');
  }
  saveState(state);
  return { ok: true };
}

export function createSessionToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'parent',
      iat: Date.now(),
      // 30 nap: a szülői oldalt ne kelljen naponta újra PIN-nel megnyitni.
      exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig, 'utf-8');
  const b = Buffer.from(expectedSig, 'utf-8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === 'parent' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function getLocalDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function resetCountersIfNewDay(): boolean {
  const today = getLocalDateKey();
  if (!state.lastUsageDate) {
    state.lastUsageDate = today;
    saveState(state);
    return false;
  }
  if (state.lastUsageDate === today) {
    return false;
  }
  state.lastUsageDate = today;
  for (const device of state.devices) {
    device.schedule.usedScreenTimeTodayMinutes = 0;
    for (const app of device.apps) {
      app.usedMinutesToday = 0;
    }
    appendDeviceAudit(device, 'rule_update', `Új nap (${today}) — napi képernyőidő-számlálók automatikusan nullázva.`);
  }
  saveState(state);
  return true;
}

export function expireLocksIfNeeded(): boolean {
  let changed = resetCountersIfNewDay();
  const now = Date.now();
  for (const device of state.devices) {
    if (
      device.remoteLock.isLocked &&
      device.remoteLock.lockUntil !== null &&
      now >= device.remoteLock.lockUntil
    ) {
      device.remoteLock.isLocked = false;
      device.remoteLock.lockedAt = null;
      device.remoteLock.lockUntil = null;
      appendDeviceAudit(device, 'unlock', 'Az időzített távoli zárolás automatikusan lejárt.');
      changed = true;
    }
  }
  if (changed) {
    saveState(state);
  }
  return changed;
}

function cloneDevice(d: ChildDevice): ChildDevice {
  return {
    ...d,
    schedule: { ...d.schedule },
    remoteLock: { ...d.remoteLock },
    apps: d.apps.map((a) => ({ ...a })),
    auditLog: d.auditLog.map((e) => ({ ...e })),
  };
}

export function getFamilyPolicySnapshot(): FamilyPolicySnapshot {
  expireLocksIfNeeded();
  return {
    parent: getParentProfile(),
    devices: state.devices.map(cloneDevice),
    serverTime: Date.now(),
  };
}

export function findDevice(deviceId?: string, pairingCode?: string): ChildDevice | null {
  expireLocksIfNeeded();
  if (pairingCode !== undefined) {
    const cleanCode = pairingCode.replace(/\D/g, '');
    if (!cleanCode) return null;
    return state.devices.find((d) => d.pairingCode === cleanCode) || null;
  }
  if (deviceId !== undefined) {
    const cleanId = deviceId.trim();
    if (!cleanId) return null;
    return state.devices.find((d) => d.id === cleanId) || null;
  }
  return null;
}

export function addChildDevice(input: {
  childName: string;
  deviceName: string;
  deviceModel?: string;
  dailyScreenTimeLimitMinutes?: number;
}): { ok: true; device: ChildDevice; snapshot: FamilyPolicySnapshot } | { ok: false; error: string } {
  const childName = input.childName.trim().slice(0, 40);
  const deviceName = input.deviceName.trim().slice(0, 48);
  const deviceModel = (input.deviceModel || 'Android Készülék').trim().slice(0, 48);

  if (childName.length < 1 || deviceName.length < 2) {
    return {
      ok: false,
      error: 'Adja meg a gyerek nevét és a készülék elnevezését.',
    };
  }

  let code = generatePairingCode();
  while (state.devices.some((d) => d.pairingCode === code)) {
    code = generatePairingCode();
  }

  const limit =
    typeof input.dailyScreenTimeLimitMinutes === 'number' &&
    Number.isFinite(input.dailyScreenTimeLimitMinutes)
      ? Math.max(15, Math.min(720, Math.round(input.dailyScreenTimeLimitMinutes)))
      : 120;

  const newDevice: ChildDevice = {
    id: `dev-${crypto.randomUUID().slice(0, 8)}`,
    pairingCode: code,
    childName,
    deviceName,
    deviceModel,
    androidVersion: 'Android APK',
    paired: false,
    lastHeartbeatAt: Date.now(),
    schedule: {
      bedtimeEnabled: true,
      bedtimeStart: '21:00',
      bedtimeEnd: '07:00',
      dailyScreenTimeLimitMinutes: limit,
      usedScreenTimeTodayMinutes: 0,
      weekendLimitEnabled: false,
      weekendDailyScreenTimeLimitMinutes: limit,
      emergencyContacts: [],
      allowDialerWhenLocked: false,
    },
    remoteLock: {
      isLocked: false,
      lockedAt: null,
      lockUntil: null,
      durationMinutes: null,
      reason: 'Pihenőidő — a szülő távolról zárolta a készüléket.',
      defaultLockDurationMinutes: 30,
    },
    apps: cloneDefaultApps('teen'),
    auditLog: [
      {
        id: `evt-${crypto.randomUUID().slice(0, 8)}`,
        timestamp: Date.now(),
        type: 'rule_update',
        message: `${deviceName} hozzáadva (Párosító kód: ${code}).`,
      },
    ],
  };

  state.devices.push(newDevice);
  saveState(state);
  return { ok: true, device: cloneDevice(newDevice), snapshot: getFamilyPolicySnapshot() };
}

export function deleteChildDevice(
  deviceId: string
): { ok: true; snapshot: FamilyPolicySnapshot } | { ok: false; status: number; error: string } {
  if (state.devices.length <= 1) {
    return {
      ok: false,
      status: 400,
      error: 'Legalább egy gyerek készüléknek maradnia kell a fiókban.',
    };
  }
  const idx = state.devices.findIndex((d) => d.id === deviceId);
  if (idx === -1) {
    return { ok: false, status: 404, error: 'A készülék nem található.' };
  }
  state.devices.splice(idx, 1);
  saveState(state);
  return { ok: true, snapshot: getFamilyPolicySnapshot() };
}

export function pairChildDeviceByCode(
  pairingCode: string,
  deviceModel?: string,
  appVersionCode?: number | null,
  appVersionName?: string | null
): { ok: true; device: ChildDevice; snapshot: FamilyPolicySnapshot } | { ok: false; error: string } {
  const clean = pairingCode.replace(/\D/g, '');
  const device = state.devices.find((d) => d.pairingCode === clean);
  if (!device) {
    return {
      ok: false,
      error: 'Érvénytelen párosító kód. Ellenőrizze a szülői felületen látható 6 jegyű kódot.',
    };
  }
  device.paired = true;
  device.lastHeartbeatAt = Date.now();
  if (deviceModel && deviceModel.trim().length > 0) {
    device.deviceModel = deviceModel.trim().slice(0, 48);
  }
  if (typeof appVersionCode === 'number' && Number.isFinite(appVersionCode) && appVersionCode > 0) {
    device.appVersionCode = Math.round(appVersionCode);
  }
  if (typeof appVersionName === 'string' && appVersionName.trim().length > 0) {
    device.appVersionName = appVersionName.trim().slice(0, 24);
  }
  appendDeviceAudit(device, 'device_sync', `${device.deviceName} sikeresen párosítva (${clean}).`);
  saveState(state);
  return { ok: true, device: cloneDevice(device), snapshot: getFamilyPolicySnapshot() };
}

/**
 * A mai napra érvényes képernyőidő-keret.
 * Hétvégén (szombat, vasárnap) a külön hétvégi keret, ha be van kapcsolva.
 */
export function effectiveDailyLimitMinutes(schedule: ScheduleRule, nowDate = new Date()): number {
  const day = nowDate.getDay(); // 0 = vasárnap, 6 = szombat
  const isWeekend = day === 0 || day === 6;
  if (
    isWeekend &&
    schedule.weekendLimitEnabled === true &&
    typeof schedule.weekendDailyScreenTimeLimitMinutes === 'number' &&
    Number.isFinite(schedule.weekendDailyScreenTimeLimitMinutes)
  ) {
    return schedule.weekendDailyScreenTimeLimitMinutes;
  }
  return schedule.dailyScreenTimeLimitMinutes;
}

export function isTimeInBedtime(schedule: ScheduleRule, nowDate = new Date()): boolean {
  if (!schedule.bedtimeEnabled) return false;
  const [sh, sm] = schedule.bedtimeStart.split(':').map(Number);
  const [eh, em] = schedule.bedtimeEnd.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return false;
  const currentMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();
  const startMinutes = sh * 60 + sm;
  const endMinutes = eh * 60 + em;
  if (startMinutes <= endMinutes) {
    return currentMinutes >= startMinutes && currentMinutes < endMinutes;
  }
  return currentMinutes >= startMinutes || currentMinutes < endMinutes;
}

export function setRemoteLockForDevice(
  deviceId: string | 'ALL',
  durationMinutes: number | null,
  reason?: string
): FamilyPolicySnapshot | null {
  const targets =
    deviceId === 'ALL' ? state.devices : state.devices.filter((d) => d.id === deviceId);
  if (targets.length === 0) return null;

  const now = Date.now();
  const cleanDuration =
    durationMinutes !== null && Number.isFinite(durationMinutes) && durationMinutes > 0
      ? Math.min(Math.round(durationMinutes), 1440)
      : null;

  for (const device of targets) {
    device.remoteLock = {
      ...device.remoteLock,
      isLocked: true,
      lockedAt: now,
      lockUntil: cleanDuration !== null ? now + cleanDuration * 60_000 : null,
      durationMinutes: cleanDuration,
      reason:
        reason && reason.trim().length > 0
          ? reason.trim().slice(0, 160)
          : device.remoteLock.reason,
      defaultLockDurationMinutes:
        cleanDuration !== null ? cleanDuration : device.remoteLock.defaultLockDurationMinutes,
    };

    const label =
      cleanDuration !== null
        ? `Távoli zárolás aktiválva (${cleanDuration} percre).`
        : 'Azonnali távoli zárolás aktiválva (kézi feloldásig).';
    appendDeviceAudit(device, 'lock', label);
  }

  saveState(state);
  return getFamilyPolicySnapshot();
}

export function clearRemoteLockForDevice(
  deviceId: string | 'ALL',
  source: 'parent' | 'child_pin' = 'parent'
): FamilyPolicySnapshot | null {
  const targets =
    deviceId === 'ALL' ? state.devices : state.devices.filter((d) => d.id === deviceId);
  if (targets.length === 0) return null;

  for (const device of targets) {
    device.remoteLock = {
      ...device.remoteLock,
      isLocked: false,
      lockedAt: null,
      lockUntil: null,
      durationMinutes: null,
    };
    appendDeviceAudit(
      device,
      'unlock',
      source === 'child_pin'
        ? 'Készülék feloldva a gyerek telefonján szülői PIN-kóddal.'
        : 'Távoli zárolás feloldva a szülői vezérlőpultból.'
    );
  }

  saveState(state);
  return getFamilyPolicySnapshot();
}

export function updateScheduleForDevice(
  deviceId: string,
  input: {
    childName?: string;
    deviceName?: string;
    dailyScreenTimeLimitMinutes?: number;
    usedScreenTimeTodayMinutes?: number;
    weekendLimitEnabled?: boolean;
    weekendDailyScreenTimeLimitMinutes?: number;
    bedtimeEnabled?: boolean;
    bedtimeStart?: string;
    bedtimeEnd?: string;
    defaultLockDurationMinutes?: number;
    lockReason?: string;
    emergencyContacts?: Array<{ label?: unknown; phone?: unknown }>;
    allowDialerWhenLocked?: boolean;
  }
): FamilyPolicySnapshot | null {
  const device = state.devices.find((d) => d.id === deviceId);
  if (!device) return null;

  if (typeof input.childName === 'string' && input.childName.trim().length > 0) {
    device.childName = input.childName.trim().slice(0, 40);
  }
  if (typeof input.deviceName === 'string' && input.deviceName.trim().length > 0) {
    device.deviceName = input.deviceName.trim().slice(0, 48);
  }
  if (
    typeof input.dailyScreenTimeLimitMinutes === 'number' &&
    Number.isFinite(input.dailyScreenTimeLimitMinutes)
  ) {
    device.schedule.dailyScreenTimeLimitMinutes = Math.max(
      10,
      Math.min(720, Math.round(input.dailyScreenTimeLimitMinutes))
    );
  }
  if (
    typeof input.usedScreenTimeTodayMinutes === 'number' &&
    Number.isFinite(input.usedScreenTimeTodayMinutes)
  ) {
    device.schedule.usedScreenTimeTodayMinutes = Math.max(
      0,
      Math.min(1440, Math.round(input.usedScreenTimeTodayMinutes))
    );
  }
  if (typeof input.weekendLimitEnabled === 'boolean') {
    device.schedule.weekendLimitEnabled = input.weekendLimitEnabled;
  }
  if (
    typeof input.weekendDailyScreenTimeLimitMinutes === 'number' &&
    Number.isFinite(input.weekendDailyScreenTimeLimitMinutes)
  ) {
    device.schedule.weekendDailyScreenTimeLimitMinutes = Math.max(
      10,
      Math.min(720, Math.round(input.weekendDailyScreenTimeLimitMinutes))
    );
  }
  if (typeof input.bedtimeEnabled === 'boolean') {
    device.schedule.bedtimeEnabled = input.bedtimeEnabled;
  }
  if (typeof input.allowDialerWhenLocked === 'boolean') {
    device.schedule.allowDialerWhenLocked = input.allowDialerWhenLocked;
  }
  if (Array.isArray(input.emergencyContacts)) {
    device.schedule.emergencyContacts = input.emergencyContacts
      .map((entry) => ({
        label: typeof entry?.label === 'string' ? entry.label.trim().slice(0, 16) : '',
        // Csak a tárcsázható karaktereket tartjuk meg.
        phone:
          typeof entry?.phone === 'string'
            ? entry.phone.replace(/[^\d+*#]/g, '').slice(0, 20)
            : '',
      }))
      .filter((entry) => entry.label.length > 0 && entry.phone.length >= 3)
      .slice(0, 3);
  }
  const timeRe = /^([01]\d|2[0-3]):([0-5]\d)$/;
  if (typeof input.bedtimeStart === 'string' && timeRe.test(input.bedtimeStart)) {
    device.schedule.bedtimeStart = input.bedtimeStart;
  }
  if (typeof input.bedtimeEnd === 'string' && timeRe.test(input.bedtimeEnd)) {
    device.schedule.bedtimeEnd = input.bedtimeEnd;
  }
  if (
    typeof input.defaultLockDurationMinutes === 'number' &&
    Number.isFinite(input.defaultLockDurationMinutes)
  ) {
    device.remoteLock.defaultLockDurationMinutes = Math.max(
      1,
      Math.min(1440, Math.round(input.defaultLockDurationMinutes))
    );
  }
  if (typeof input.lockReason === 'string' && input.lockReason.trim().length > 0) {
    device.remoteLock.reason = input.lockReason.trim().slice(0, 160);
  }

  appendDeviceAudit(
    device,
    'rule_update',
    `Képernyőidő és zárolási beállítások frissítve (napi limit: ${device.schedule.dailyScreenTimeLimitMinutes} perc).`
  );
  saveState(state);
  return getFamilyPolicySnapshot();
}

export function updateAppRuleForDevice(
  deviceId: string,
  appId: string,
  updates: { status?: AppFilterStatus; dailyLimitMinutes?: number }
): FamilyPolicySnapshot | null {
  const device = state.devices.find((d) => d.id === deviceId);
  if (!device) return null;
  const target = device.apps.find((a) => a.id === appId);
  if (!target) return null;

  if (updates.status && ['allowed', 'blocked', 'limited'].includes(updates.status)) {
    target.status = updates.status;
  }
  if (
    typeof updates.dailyLimitMinutes === 'number' &&
    Number.isFinite(updates.dailyLimitMinutes)
  ) {
    target.dailyLimitMinutes = Math.max(0, Math.min(480, Math.round(updates.dailyLimitMinutes)));
  }

  const statusText =
    target.status === 'allowed'
      ? 'Engedélyezve'
      : target.status === 'blocked'
        ? 'Tiltva'
        : `${target.dailyLimitMinutes} perc/nap limit`;
  appendDeviceAudit(device, 'rule_update', `${target.appName} szabály módosítva: ${statusText}.`);
  saveState(state);
  return getFamilyPolicySnapshot();
}

export function addAppRuleForDevice(
  deviceId: string,
  input: {
    appName: string;
    packageName: string;
    category: AppCategory;
    status: AppFilterStatus;
    dailyLimitMinutes: number;
  }
): { ok: true; snapshot: FamilyPolicySnapshot } | { ok: false; error: string } {
  const device = state.devices.find((d) => d.id === deviceId);
  if (!device) {
    return { ok: false, error: 'A kiválasztott gyerek készülék nem található.' };
  }

  const appName = input.appName.trim().slice(0, 48);
  const packageName = input.packageName.trim().toLowerCase().slice(0, 96);
  if (appName.length < 2) {
    return { ok: false, error: 'Az alkalmazás neve legalább 2 karakter legyen.' };
  }
  if (!/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(packageName)) {
    return {
      ok: false,
      error: 'Érvénytelen Android csomagnév (pl. com.example.app).',
    };
  }
  if (device.apps.some((a) => a.packageName === packageName)) {
    return { ok: false, error: 'Ez az Android csomagnév már szerepel a készülék listájában.' };
  }

  // Ha korábban törölve lett, a kézi hozzáadás feloldja a tiltólistát.
  if (Array.isArray(device.removedPackages)) {
    device.removedPackages = device.removedPackages.filter((p) => p !== packageName);
  }

  device.apps.push({
    id: `app-${crypto.randomUUID().slice(0, 8)}`,
    appName,
    packageName,
    category: input.category,
    status: input.status,
    dailyLimitMinutes:
      input.status === 'limited' ? Math.max(1, Math.min(480, input.dailyLimitMinutes || 30)) : 0,
    usedMinutesToday: 0,
  });
  appendDeviceAudit(
    device,
    'rule_update',
    `Új alkalmazás hozzáadva a szűrőhöz: ${appName} (${packageName}).`
  );
  saveState(state);
  return { ok: true, snapshot: getFamilyPolicySnapshot() };
}

export function deleteAppRuleForDevice(
  deviceId: string,
  appId: string
): FamilyPolicySnapshot | null {
  const device = state.devices.find((d) => d.id === deviceId);
  if (!device) return null;
  const idx = device.apps.findIndex((a) => a.id === appId);
  if (idx === -1) return null;
  const [removed] = device.apps.splice(idx, 1);
  // Jegyezzük meg, hogy a szülő törölte: az alapértelmezett lista ne tegye vissza.
  const pkg = removed.packageName.toLowerCase().trim();
  if (!Array.isArray(device.removedPackages)) {
    device.removedPackages = [];
  }
  if (pkg.length > 0 && !device.removedPackages.includes(pkg)) {
    device.removedPackages.push(pkg);
  }
  appendDeviceAudit(device, 'rule_update', `${removed.appName} eltávolítva a listából.`);
  saveState(state);
  return getFamilyPolicySnapshot();
}

export function recordChildHeartbeat(
  deviceId?: string,
  pairingCode?: string,
  minutesIncrement = 0,
  packageName?: string,
  appVersionCode?: number | null,
  appVersionName?: string | null
): {
  allowed: boolean;
  blockReason: string | null;
  device: ChildDevice;
  snapshot: FamilyPolicySnapshot;
} | null {
  const device = findDevice(deviceId, pairingCode);
  if (!device) return null;

  device.paired = true;
  device.lastHeartbeatAt = Date.now();
  if (typeof appVersionCode === 'number' && Number.isFinite(appVersionCode) && appVersionCode > 0) {
    device.appVersionCode = Math.round(appVersionCode);
  }
  if (typeof appVersionName === 'string' && appVersionName.trim().length > 0) {
    device.appVersionName = appVersionName.trim().slice(0, 24);
  }

  if (device.remoteLock.isLocked) {
    saveState(state);
    return {
      allowed: false,
      blockReason: device.remoteLock.reason,
      device: cloneDevice(device),
      snapshot: getFamilyPolicySnapshot(),
    };
  }

  if (isTimeInBedtime(device.schedule)) {
    saveState(state);
    return {
      allowed: false,
      blockReason: `Esti pihenőidő aktív (${device.schedule.bedtimeStart} – ${device.schedule.bedtimeEnd}).`,
      device: cloneDevice(device),
      snapshot: getFamilyPolicySnapshot(),
    };
  }

  if (device.schedule.usedScreenTimeTodayMinutes >= effectiveDailyLimitMinutes(device.schedule)) {
    saveState(state);
    return {
      allowed: false,
      blockReason: 'A napi képernyőidő-keret elfogyott.',
      device: cloneDevice(device),
      snapshot: getFamilyPolicySnapshot(),
    };
  }

  if (packageName) {
    const pkgLower = packageName.trim().toLowerCase();
    const aliases = new Set<string>([pkgLower]);
    if (pkgLower === 'com.facebook.lite') aliases.add('com.facebook.katana');
    if (pkgLower === 'com.facebook.mlite') aliases.add('com.facebook.orca');
    if (pkgLower === 'com.ss.android.ugc.trill' || pkgLower === 'com.zhiliaoapp.musically.go') {
      aliases.add('com.zhiliaoapp.musically');
    }
    if (pkgLower === 'com.instagram.lite') aliases.add('com.instagram.android');
    if (pkgLower === 'com.google.android.apps.youtube.kids') aliases.add('com.google.android.youtube');

    const app = device.apps.find((a) => aliases.has(a.packageName.toLowerCase()));
    if (app) {
      if (app.status === 'blocked') {
        appendDeviceAudit(
          device,
          'app_blocked',
          `${app.appName} indítása megakadályozva (tiltott alkalmazás).`
        );
        saveState(state);
        return {
          allowed: false,
          blockReason: `A szülő letiltotta a(z) ${app.appName} alkalmazást.`,
          device: cloneDevice(device),
          snapshot: getFamilyPolicySnapshot(),
        };
      }
      if (app.status === 'limited' && app.usedMinutesToday >= app.dailyLimitMinutes) {
        appendDeviceAudit(
          device,
          'app_blocked',
          `${app.appName} napi időkorlátja (${app.dailyLimitMinutes} perc) lejárt.`
        );
        saveState(state);
        return {
          allowed: false,
          blockReason: `A(z) ${app.appName} napi ${app.dailyLimitMinutes} perces limitje elfogyott.`,
          device: cloneDevice(device),
          snapshot: getFamilyPolicySnapshot(),
        };
      }
      if (minutesIncrement > 0) {
        app.usedMinutesToday = Math.min(1440, app.usedMinutesToday + minutesIncrement);
      }
      if (app.status === 'limited' && app.usedMinutesToday >= app.dailyLimitMinutes) {
        device.schedule.usedScreenTimeTodayMinutes = Math.min(
          1440,
          device.schedule.usedScreenTimeTodayMinutes + Math.max(0, minutesIncrement)
        );
        appendDeviceAudit(
          device,
          'app_blocked',
          `${app.appName} napi időkorlátja (${app.dailyLimitMinutes} perc) lejárt.`
        );
        saveState(state);
        return {
          allowed: false,
          blockReason: `A(z) ${app.appName} napi ${app.dailyLimitMinutes} perces limitje elfogyott.`,
          device: cloneDevice(device),
          snapshot: getFamilyPolicySnapshot(),
        };
      }
    }
  }

  if (minutesIncrement > 0) {
    device.schedule.usedScreenTimeTodayMinutes = Math.min(
      1440,
      device.schedule.usedScreenTimeTodayMinutes + minutesIncrement
    );
  }

  if (device.schedule.usedScreenTimeTodayMinutes >= effectiveDailyLimitMinutes(device.schedule)) {
    saveState(state);
    return {
      allowed: false,
      blockReason: 'A napi képernyőidő-keret elfogyott.',
      device: cloneDevice(device),
      snapshot: getFamilyPolicySnapshot(),
    };
  }

  saveState(state);
  return {
    allowed: true,
    blockReason: null,
    device: cloneDevice(device),
    snapshot: getFamilyPolicySnapshot(),
  };
}

export function resetDailyUsageCounters(deviceId: string): FamilyPolicySnapshot | null {
  const device = state.devices.find((d) => d.id === deviceId);
  if (!device) return null;
  device.schedule.usedScreenTimeTodayMinutes = 0;
  for (const app of device.apps) {
    app.usedMinutesToday = 0;
  }
  appendDeviceAudit(device, 'rule_update', 'Napi képernyőidő-számlálók nullázva.');
  saveState(state);
  return getFamilyPolicySnapshot();
}

function normalizeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export const DEFAULT_APK_DOWNLOAD_URL =
  'https://github.com/mifotohu/GyerekZar/releases/latest/download/gyerekzar.apk';

export function getApkDownloadUrl(): string {
  return normalizeHttpUrl(process.env.PUBLIC_APK_URL) || DEFAULT_APK_DOWNLOAD_URL;
}

export function setApkDownloadUrl(
  rawUrl: string | null
): { ok: true; apkDownloadUrl: string | null } | { ok: false; error: string } {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    state.apkDownloadUrl = null;
    saveState(state);
    return { ok: true, apkDownloadUrl: getApkDownloadUrl() };
  }
  const normalized = normalizeHttpUrl(trimmed);
  if (!normalized) {
    return {
      ok: false,
      error: 'Kérjük, érvényes http:// vagy https:// kezdetű letöltési linket adjon meg.',
    };
  }
  state.apkDownloadUrl = normalized;
  saveState(state);
  return { ok: true, apkDownloadUrl: normalized };
}
