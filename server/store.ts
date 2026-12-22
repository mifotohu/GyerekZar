/**
 * GyerekZár – adatkezelés több családhoz.
 *
 * Korábban az egész rendszer EGY családot szolgált ki: egy PIN, egy
 * adatbázissor ('main'). Innentől minden család külön sorban lakik, és a
 * családok jegyzékét egy külön sor ('families') tartja nyilván.
 *
 * Tárolt sorok (lásd server/storage.ts):
 *   'families'       – a családok jegyzéke + a párosító kódok → család hozzárendelés
 *   'family-<slug>'  – egy család teljes állapota
 *   'bugreport-<id>' – egy hibabejelentés
 *   'main'           – a régi, egycsaládos sor. CSAK OLVASSUK (átköltöztetés).
 *
 * Fontos: szerver nélküli (Vercel) környezetben minden kérést más példány
 * szolgálhat ki, ezért nincs tartós memóriabeli állapot: minden kérés betölti,
 * amire szüksége van, és a válasz előtt kiírja.
 */
import crypto from 'node:crypto';
import type {
  AppCategory,
  AppFilterStatus,
  AuditEvent,
  ChildDevice,
  FamilyPolicySnapshot,
  ParentProfile,
  ScheduleRule,
} from '../src/types/parental.ts';
import { cloneDefaultApps, mergeCatalogIntoDevices } from './appCatalog.ts';
import { deleteRow, readRow, remoteStorageEnabled, writeRow } from './storage.ts';

export { remoteStorageEnabled };

const INDEX_ROW_ID = 'families';
const LEGACY_ROW_ID = (process.env.SUPABASE_STATE_ROW || 'main').trim();

/* ==========================================================================
 * Típusok
 * ======================================================================== */

export interface FamilyRecord {
  /** A webcím vége: pl. 'kovacsek-k7m2'. Ez azonosítja a családot. */
  slug: string;
  name: string;
  createdAt: number;
  /** Letiltott család: senki nem tud belépni, a telefonok sem szinkronizálnak. */
  disabled?: boolean;
  /** Az átköltöztetett, eredeti család. Csak ennél él a PARENT_PIN környezeti változó. */
  legacy?: boolean;
  pinHash: string | null;
  parent: ParentProfile | null;
  lastUsageDate?: string;
  devices: ChildDevice[];
}

export interface FamilyIndexEntry {
  slug: string;
  name: string;
  parentName: string;
  email: string;
  createdAt: number;
  disabled?: boolean;
  legacy?: boolean;
  deviceCount: number;
  lastHeartbeatAt: number | null;
}

export interface BugReportSummary {
  id: string;
  createdAt: number;
  familySlug: string;
  familyName: string;
  summary: string;
  hasScreenshot: boolean;
  emailStatus: 'sent' | 'pending' | 'failed';
}

export interface BugReportRecord extends BugReportSummary {
  message: string;
  /** data:image/... formátumú képernyőkép, ha a szülő csatolt. */
  screenshot: string | null;
  diagnostics: Record<string, unknown>;
}

export interface FamiliesIndex {
  version: number;
  sessionSecret: string;
  families: FamilyIndexEntry[];
  /** párosító kód → család slug. Globálisan egyedi kódok. */
  pairingCodes: Record<string, string>;
  bugReports: BugReportSummary[];
  migratedFromLegacy?: boolean;
}

export function familyRowId(slug: string): string {
  return `family-${slug}`;
}

/* ==========================================================================
 * Jegyzék betöltése, mentése, átköltöztetés a régi sorból
 * ======================================================================== */

function emptyIndex(): FamiliesIndex {
  return {
    version: 1,
    sessionSecret: crypto.randomBytes(32).toString('hex'),
    families: [],
    pairingCodes: {},
    bugReports: [],
  };
}

function normalizeIndex(raw: Partial<FamiliesIndex> | null): FamiliesIndex | null {
  if (!raw || typeof raw !== 'object') return null;
  if (!Array.isArray(raw.families)) return null;
  return {
    version: typeof raw.version === 'number' ? raw.version : 1,
    sessionSecret:
      typeof raw.sessionSecret === 'string' && raw.sessionSecret.length >= 32
        ? raw.sessionSecret
        : crypto.randomBytes(32).toString('hex'),
    families: raw.families,
    pairingCodes: raw.pairingCodes && typeof raw.pairingCodes === 'object' ? raw.pairingCodes : {},
    bugReports: Array.isArray(raw.bugReports) ? raw.bugReports : [],
    migratedFromLegacy: raw.migratedFromLegacy === true,
  };
}

/**
 * Beolvassa a családok jegyzékét. Ha még nincs, megpróbálja átköltöztetni a
 * régi, egycsaládos sort ('main'), majd létrehozza a jegyzéket.
 *
 * A régi sort SOHA nem írjuk felül és nem töröljük: ha valami félresikerül,
 * az eredeti adat a helyén marad.
 */
export async function loadIndex(): Promise<FamiliesIndex> {
  const existing = normalizeIndex(await readRow<Partial<FamiliesIndex>>(INDEX_ROW_ID));
  if (existing) return existing;

  const fresh = emptyIndex();
  const migrated = await migrateLegacyFamily(fresh);
  fresh.migratedFromLegacy = migrated;
  await writeRow(INDEX_ROW_ID, fresh);
  return fresh;
}

export async function saveIndex(index: FamiliesIndex): Promise<boolean> {
  return writeRow(INDEX_ROW_ID, index);
}

/**
 * A jegyzék módosítása: frissen beolvassa, módosítja, kiírja. Így két
 * egyszerre érkező kérés sem írja felül egymás bejegyzéseit (csak nagyon
 * ritka, egyidejű írásnál fordulhat elő ütközés).
 */
export async function updateIndex(
  mutate: (index: FamiliesIndex) => void | Promise<void>
): Promise<FamiliesIndex> {
  const index = await loadIndex();
  await mutate(index);
  await saveIndex(index);
  return index;
}

interface LegacyState {
  pinHash?: string | null;
  parent?: ParentProfile | null;
  lastUsageDate?: string;
  devices?: ChildDevice[];
}

/** A régi 'main' sor átköltöztetése az első családdá. */
async function migrateLegacyFamily(index: FamiliesIndex): Promise<boolean> {
  const legacy = await readRow<LegacyState>(LEGACY_ROW_ID);
  if (!legacy || !Array.isArray(legacy.devices) || legacy.devices.length === 0) {
    return false;
  }

  const familyName = (legacy.parent?.name || '').trim() || 'Első család';
  const slug = buildUniqueSlug(familyName, index);
  const devices = legacy.devices;
  mergeCatalogIntoDevices(devices);

  const record: FamilyRecord = {
    slug,
    name: familyName,
    createdAt: Date.now(),
    legacy: true,
    pinHash: legacy.pinHash ?? null,
    parent: legacy.parent ?? null,
    lastUsageDate: legacy.lastUsageDate,
    devices,
  };

  const ok = await writeRow(familyRowId(slug), record);
  if (!ok) return false;

  index.families.push(indexEntryFromRecord(record));
  // A már kiadott APK-k a RÉGI párosító kódokkal dolgoznak: ezeket
  // változatlanul átvesszük, így a telefonoknak nem kell újrapárosodni.
  for (const device of devices) {
    const code = String(device.pairingCode || '').trim();
    if (code) index.pairingCodes[code] = slug;
  }
  console.log(`A régi ('${LEGACY_ROW_ID}') beállítások átköltöztetve: /cs/${slug}`);
  return true;
}

function indexEntryFromRecord(record: FamilyRecord): FamilyIndexEntry {
  const lastHeartbeat = record.devices.reduce<number | null>((acc, d) => {
    const t = typeof d.lastHeartbeatAt === 'number' ? d.lastHeartbeatAt : 0;
    return acc === null || t > acc ? t : acc;
  }, null);
  return {
    slug: record.slug,
    name: record.name,
    parentName: record.parent?.name || '',
    email: record.parent?.email || '',
    createdAt: record.createdAt,
    disabled: record.disabled === true,
    legacy: record.legacy === true,
    deviceCount: record.devices.length,
    lastHeartbeatAt: lastHeartbeat,
  };
}

/* ==========================================================================
 * Család: betöltés, létrehozás, mentés
 * ======================================================================== */

export function normalizeSlug(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .slice(0, 64)
    .replace(/[^a-z0-9-]/g, '');
}

/** Ékezetek nélküli, kisbetűs, kötőjeles változat a család nevéből. */
export function slugifyName(raw: string): string {
  const base = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24)
    .replace(/-+$/g, '');
  return base || 'csalad';
}

// Összetéveszthető karakterek (0/o, 1/l/i) nélkül.
const SLUG_CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

function randomSlugCode(length = 4): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += SLUG_CODE_ALPHABET[crypto.randomInt(0, SLUG_CODE_ALPHABET.length)];
  }
  return out;
}

function buildUniqueSlug(familyName: string, index: FamiliesIndex): string {
  const base = slugifyName(familyName);
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const candidate = `${base}-${randomSlugCode()}`;
    if (!index.families.some((f) => f.slug === candidate)) {
      return candidate;
    }
  }
  return `${base}-${crypto.randomUUID().slice(0, 8)}`;
}

/** Új családok párosító kódja: 8 számjegy, globálisan egyedi. */
function generatePairingCode(index: FamiliesIndex, digits = 8): string {
  const min = 10 ** (digits - 1);
  const max = 10 ** digits - 1;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const code = String(crypto.randomInt(min, max));
    if (!index.pairingCodes[code]) return code;
  }
  return String(crypto.randomInt(min, max));
}

export async function loadFamily(slug: string): Promise<FamilyRecord | null> {
  const clean = normalizeSlug(slug);
  if (!clean) return null;
  const record = await readRow<FamilyRecord>(familyRowId(clean));
  if (!record || !Array.isArray(record.devices)) return null;
  record.slug = clean;
  if (mergeCatalogIntoDevices(record.devices)) {
    await writeRow(familyRowId(clean), record);
  }
  return record;
}

export async function saveFamily(record: FamilyRecord): Promise<boolean> {
  return writeRow(familyRowId(record.slug), record);
}

/**
 * Elmenti a családot, és ha kell, frissíti a jegyzék összegző adatait is
 * (készülékszám, utolsó jelzés). A jegyzéket csak akkor írjuk, ha tényleg
 * változott valami — különben minden telefonos jelzés írná.
 */
export async function saveFamilyAndIndex(
  record: FamilyRecord,
  index?: FamiliesIndex
): Promise<void> {
  await saveFamily(record);
  const fresh = index ?? (await loadIndex());
  const entry = fresh.families.find((f) => f.slug === record.slug);
  const next = indexEntryFromRecord(record);
  if (!entry) {
    fresh.families.push(next);
    await saveIndex(fresh);
    return;
  }
  const heartbeatMovedALot =
    (next.lastHeartbeatAt || 0) - (entry.lastHeartbeatAt || 0) > 10 * 60 * 1000;
  if (
    entry.deviceCount !== next.deviceCount ||
    entry.name !== next.name ||
    entry.parentName !== next.parentName ||
    entry.email !== next.email ||
    entry.disabled !== next.disabled ||
    heartbeatMovedALot
  ) {
    Object.assign(entry, next);
    await saveIndex(fresh);
  }
}

export interface CreateFamilyInput {
  familyName: string;
  parentName: string;
  pin: string;
  email?: string;
}

export async function createFamily(
  input: CreateFamilyInput
): Promise<{ ok: true; family: FamilyRecord } | { ok: false; status: number; error: string }> {
  const familyName = String(input.familyName || '').trim().slice(0, 48);
  const parentName = String(input.parentName || '').trim().slice(0, 60);
  const email = String(input.email || '').trim().slice(0, 100);
  const pin = String(input.pin || '').trim();

  if (familyName.length < 2) {
    return { ok: false, status: 400, error: 'A család neve legalább 2 karakter legyen.' };
  }
  if (parentName.length < 2) {
    return { ok: false, status: 400, error: 'Adja meg a szülő nevét.' };
  }
  if (!isValidPinFormat(pin)) {
    return { ok: false, status: 400, error: 'A PIN-kódnak 4–8 számjegyből kell állnia.' };
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, status: 400, error: 'Kérjük, adjon meg érvényes e-mail címet.' };
  }

  const index = await loadIndex();
  const slug = buildUniqueSlug(familyName, index);
  const record: FamilyRecord = {
    slug,
    name: familyName,
    createdAt: Date.now(),
    pinHash: hashPin(pin),
    parent: { name: parentName, email },
    lastUsageDate: getLocalDateKey(),
    devices: [],
  };

  const saved = await saveFamily(record);
  if (!saved) {
    return {
      ok: false,
      status: 503,
      error: 'Az adatbázis most nem elérhető, a regisztráció nem mentődött el. Próbálja újra!',
    };
  }

  index.families.push(indexEntryFromRecord(record));
  await saveIndex(index);
  return { ok: true, family: record };
}

export async function setFamilyDisabled(
  slug: string,
  disabled: boolean
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const record = await loadFamily(slug);
  if (!record) return { ok: false, status: 404, error: 'A család nem található.' };
  record.disabled = disabled;
  await saveFamily(record);
  await updateIndex((index) => {
    const entry = index.families.find((f) => f.slug === record.slug);
    if (entry) entry.disabled = disabled;
  });
  return { ok: true };
}

export async function deleteFamily(
  slug: string
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const clean = normalizeSlug(slug);
  const index = await loadIndex();
  const idx = index.families.findIndex((f) => f.slug === clean);
  if (idx === -1) return { ok: false, status: 404, error: 'A család nem található.' };

  index.families.splice(idx, 1);
  for (const [code, owner] of Object.entries(index.pairingCodes)) {
    if (owner === clean) delete index.pairingCodes[code];
  }
  await saveIndex(index);
  await deleteRow(familyRowId(clean));
  return { ok: true };
}

/** Egy párosító kódból megkeresi a családot (a gyerek telefonja csak a kódot ismeri). */
export async function resolveFamilyByPairingCode(
  rawCode: string
): Promise<{ family: FamilyRecord; index: FamiliesIndex } | null> {
  const code = String(rawCode || '').replace(/\D/g, '');
  if (!code) return null;
  const index = await loadIndex();
  const slug = index.pairingCodes[code];
  if (!slug) return null;
  const family = await loadFamily(slug);
  if (!family) return null;
  return { family, index };
}

/* ==========================================================================
 * PIN és munkamenet
 * ======================================================================== */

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

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,8}$/.test(pin);
}

export function isEnvPinActive(): boolean {
  const val = process.env.PARENT_PIN?.trim() ?? '';
  return /^\d{4,8}$/.test(val);
}

function safeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Egy család PIN-kódjának ellenőrzése.
 * A PARENT_PIN környezeti változó CSAK az átköltöztetett, eredeti családnál
 * érvényes — különben egyetlen PIN nyitná minden család adatait.
 */
export function verifyParentPin(family: FamilyRecord, pin: string): boolean {
  if (family.pinHash && verifyPinHash(pin, family.pinHash)) return true;
  if (family.legacy === true && isEnvPinActive()) {
    return safeEquals(pin, process.env.PARENT_PIN!.trim());
  }
  return false;
}

export function isPinConfigured(family: FamilyRecord): boolean {
  return Boolean(family.pinHash) || (family.legacy === true && isEnvPinActive());
}

export function changeParentPin(
  family: FamilyRecord,
  currentPin: string,
  newPin: string
): { ok: true } | { ok: false; status: number; error: string } {
  if (!verifyParentPin(family, currentPin)) {
    return { ok: false, status: 401, error: 'A jelenlegi PIN-kód hibás.' };
  }
  if (!isValidPinFormat(newPin)) {
    return { ok: false, status: 400, error: 'Az új PIN-kódnak 4–8 számjegyből kell állnia.' };
  }
  family.pinHash = hashPin(newPin);
  if (family.devices[0]) {
    appendDeviceAudit(family.devices[0], 'pin_change', 'A szülői PIN-kód megváltoztatva.');
  }
  return { ok: true };
}

/**
 * A régi (egycsaládos) rendszerben a szülő a PIN-t a belépéskor állította be.
 * Az átköltöztetett családnál ez megmarad; új családnál a regisztráció adja.
 */
export function setupInitialParentAndPin(
  family: FamilyRecord,
  input: { pin: string; name?: string; email?: string }
): { ok: true } | { ok: false; status: number; error: string } {
  if (family.pinHash) {
    return {
      ok: false,
      status: 409,
      error: 'Ehhez a családhoz már tartozik PIN-kód. Lépjen be a PIN-kódjával.',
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
  family.pinHash = hashPin(input.pin);
  family.parent = { name: cleanName, email: cleanEmail };
  return { ok: true };
}

interface TokenPayload {
  role: 'parent' | 'admin';
  fam?: string;
  iat: number;
  exp: number;
}

/**
 * A munkamenet-jegyek aláírókulcsa. Ha a SESSION_SECRET környezeti változó
 * meg van adva (min. 16 karakter), azt használjuk — így a jegyek akkor is
 * érvényesek maradnak, ha a jegyzék sora újraépülne.
 */
function sessionSecretOf(index: FamiliesIndex): string {
  const envSecret = (process.env.SESSION_SECRET || '').trim();
  return envSecret.length >= 16 ? envSecret : index.sessionSecret;
}

function signToken(index: FamiliesIndex, payload: TokenPayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', sessionSecretOf(index))
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function readToken(index: FamiliesIndex, token: string | undefined): TokenPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto
    .createHmac('sha256', sessionSecretOf(index))
    .update(body)
    .digest('base64url');
  if (!safeEquals(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as TokenPayload;
    if (typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

const PARENT_SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const ADMIN_SESSION_MS = 12 * 60 * 60 * 1000;

export function createSessionToken(index: FamiliesIndex, familySlug: string): string {
  return signToken(index, {
    role: 'parent',
    fam: familySlug,
    iat: Date.now(),
    exp: Date.now() + PARENT_SESSION_MS,
  });
}

/** A munkamenetből visszaadja, melyik család szülője lépett be. */
export function familySlugFromToken(
  index: FamiliesIndex,
  token: string | undefined
): string | null {
  const payload = readToken(index, token);
  if (!payload || payload.role !== 'parent' || typeof payload.fam !== 'string') return null;
  return payload.fam;
}

export function isAdminConfigured(): boolean {
  return (process.env.ADMIN_PASSWORD || '').trim().length >= 6;
}

export function verifyAdminPassword(password: string): boolean {
  const expected = (process.env.ADMIN_PASSWORD || '').trim();
  if (expected.length < 6) return false;
  return safeEquals(String(password || '').trim(), expected);
}

export function createAdminToken(index: FamiliesIndex): string {
  return signToken(index, { role: 'admin', iat: Date.now(), exp: Date.now() + ADMIN_SESSION_MS });
}

export function isAdminToken(index: FamiliesIndex, token: string | undefined): boolean {
  const payload = readToken(index, token);
  return payload?.role === 'admin';
}

/* ==========================================================================
 * Napló, napi nullázás, zárolás lejárat
 * ======================================================================== */

function appendDeviceAudit(
  device: ChildDevice,
  type: AuditEvent['type'],
  message: string
): void {
  if (!Array.isArray(device.auditLog)) device.auditLog = [];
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

function getLocalDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function resetCountersIfNewDay(family: FamilyRecord): boolean {
  const today = getLocalDateKey();
  if (!family.lastUsageDate) {
    family.lastUsageDate = today;
    return true;
  }
  if (family.lastUsageDate === today) return false;
  family.lastUsageDate = today;
  for (const device of family.devices) {
    device.schedule.usedScreenTimeTodayMinutes = 0;
    for (const app of device.apps) {
      app.usedMinutesToday = 0;
    }
    appendDeviceAudit(
      device,
      'rule_update',
      `Új nap (${today}) — napi képernyőidő-számlálók automatikusan nullázva.`
    );
  }
  return true;
}

export function expireLocksIfNeeded(family: FamilyRecord): boolean {
  let changed = resetCountersIfNewDay(family);
  const now = Date.now();
  for (const device of family.devices) {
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

export function getFamilyPolicySnapshot(family: FamilyRecord): FamilyPolicySnapshot {
  expireLocksIfNeeded(family);
  return {
    parent: family.parent ? { ...family.parent } : null,
    devices: family.devices.map(cloneDevice),
    serverTime: Date.now(),
    family: { slug: family.slug, name: family.name },
  };
}

export function findDevice(
  family: FamilyRecord,
  deviceId?: string,
  pairingCode?: string
): ChildDevice | null {
  expireLocksIfNeeded(family);
  if (pairingCode !== undefined) {
    const cleanCode = String(pairingCode).replace(/\D/g, '');
    if (!cleanCode) return null;
    return family.devices.find((d) => d.pairingCode === cleanCode) || null;
  }
  if (deviceId !== undefined) {
    const cleanId = deviceId.trim();
    if (!cleanId) return null;
    return family.devices.find((d) => d.id === cleanId) || null;
  }
  return null;
}

/* ==========================================================================
 * Készülékek
 * ======================================================================== */

export async function addChildDevice(
  family: FamilyRecord,
  input: {
    childName: string;
    deviceName: string;
    deviceModel?: string;
    dailyScreenTimeLimitMinutes?: number;
  }
): Promise<{ ok: true; device: ChildDevice } | { ok: false; error: string }> {
  const childName = String(input.childName || '').trim().slice(0, 40);
  const deviceName = String(input.deviceName || '').trim().slice(0, 48);
  const deviceModel = (input.deviceModel || 'Android Készülék').trim().slice(0, 48);

  if (childName.length < 1 || deviceName.length < 2) {
    return { ok: false, error: 'Adja meg a gyerek nevét és a készülék elnevezését.' };
  }
  if (family.devices.length >= 12) {
    return { ok: false, error: 'Egy családhoz legfeljebb 12 készülék vehető fel.' };
  }

  // A párosító kódnak GLOBÁLISAN egyedinek kell lennie, hiszen a gyerek
  // telefonja csak ezt ismeri — ebből kell megtalálni a családot.
  const index = await loadIndex();
  const code = generatePairingCode(index);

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

  family.devices.push(newDevice);
  index.pairingCodes[code] = family.slug;
  await saveFamily(family);
  const entry = index.families.find((f) => f.slug === family.slug);
  if (entry) {
    Object.assign(entry, indexEntryFromRecord(family));
  } else {
    index.families.push(indexEntryFromRecord(family));
  }
  await saveIndex(index);

  return { ok: true, device: cloneDevice(newDevice) };
}

export async function deleteChildDevice(
  family: FamilyRecord,
  deviceId: string
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const idx = family.devices.findIndex((d) => d.id === deviceId);
  if (idx === -1) {
    return { ok: false, status: 404, error: 'A készülék nem található.' };
  }
  const [removed] = family.devices.splice(idx, 1);
  await saveFamily(family);
  await updateIndex((index) => {
    if (removed?.pairingCode) delete index.pairingCodes[removed.pairingCode];
    const entry = index.families.find((f) => f.slug === family.slug);
    if (entry) Object.assign(entry, indexEntryFromRecord(family));
  });
  return { ok: true };
}

export function pairChildDeviceByCode(
  family: FamilyRecord,
  pairingCode: string,
  deviceModel?: string,
  appVersionCode?: number | null,
  appVersionName?: string | null
): { ok: true; device: ChildDevice } | { ok: false; error: string } {
  const clean = String(pairingCode || '').replace(/\D/g, '');
  const device = family.devices.find((d) => d.pairingCode === clean);
  if (!device) {
    return {
      ok: false,
      error: 'Érvénytelen párosító kód. Ellenőrizze a szülői felületen látható kódot.',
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
  return { ok: true, device: cloneDevice(device) };
}

/* ==========================================================================
 * Időkorlátok, zárolás, szabályok
 * ======================================================================== */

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
  family: FamilyRecord,
  deviceId: string | 'ALL',
  durationMinutes: number | null,
  reason?: string
): boolean {
  const targets =
    deviceId === 'ALL' ? family.devices : family.devices.filter((d) => d.id === deviceId);
  if (targets.length === 0) return false;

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
        reason && reason.trim().length > 0 ? reason.trim().slice(0, 160) : device.remoteLock.reason,
      defaultLockDurationMinutes:
        cleanDuration !== null ? cleanDuration : device.remoteLock.defaultLockDurationMinutes,
    };
    appendDeviceAudit(
      device,
      'lock',
      cleanDuration !== null
        ? `Távoli zárolás aktiválva (${cleanDuration} percre).`
        : 'Azonnali távoli zárolás aktiválva (kézi feloldásig).'
    );
  }
  return true;
}

export function clearRemoteLockForDevice(
  family: FamilyRecord,
  deviceId: string | 'ALL',
  source: 'parent' | 'child_pin' = 'parent'
): boolean {
  const targets =
    deviceId === 'ALL' ? family.devices : family.devices.filter((d) => d.id === deviceId);
  if (targets.length === 0) return false;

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
  return true;
}

export function updateScheduleForDevice(
  family: FamilyRecord,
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
): boolean {
  const device = family.devices.find((d) => d.id === deviceId);
  if (!device) return false;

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
  return true;
}

export function updateAppRuleForDevice(
  family: FamilyRecord,
  deviceId: string,
  appId: string,
  updates: { status?: AppFilterStatus; dailyLimitMinutes?: number }
): boolean {
  const device = family.devices.find((d) => d.id === deviceId);
  if (!device) return false;
  const target = device.apps.find((a) => a.id === appId);
  if (!target) return false;

  if (updates.status && ['allowed', 'blocked', 'limited'].includes(updates.status)) {
    target.status = updates.status;
  }
  if (typeof updates.dailyLimitMinutes === 'number' && Number.isFinite(updates.dailyLimitMinutes)) {
    target.dailyLimitMinutes = Math.max(0, Math.min(480, Math.round(updates.dailyLimitMinutes)));
  }

  const statusText =
    target.status === 'allowed'
      ? 'Engedélyezve'
      : target.status === 'blocked'
        ? 'Tiltva'
        : `${target.dailyLimitMinutes} perc/nap limit`;
  appendDeviceAudit(device, 'rule_update', `${target.appName} szabály módosítva: ${statusText}.`);
  return true;
}

export function addAppRuleForDevice(
  family: FamilyRecord,
  deviceId: string,
  input: {
    appName: string;
    packageName: string;
    category: AppCategory;
    status: AppFilterStatus;
    dailyLimitMinutes: number;
  }
): { ok: true } | { ok: false; error: string } {
  const device = family.devices.find((d) => d.id === deviceId);
  if (!device) {
    return { ok: false, error: 'A kiválasztott gyerek készülék nem található.' };
  }

  const appName = input.appName.trim().slice(0, 48);
  const packageName = input.packageName.trim().toLowerCase().slice(0, 96);
  if (appName.length < 2) {
    return { ok: false, error: 'Az alkalmazás neve legalább 2 karakter legyen.' };
  }
  if (!/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(packageName)) {
    return { ok: false, error: 'Érvénytelen Android csomagnév (pl. com.example.app).' };
  }
  if (device.apps.some((a) => a.packageName === packageName)) {
    return { ok: false, error: 'Ez az Android csomagnév már szerepel a készülék listájában.' };
  }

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
  return { ok: true };
}

export function deleteAppRuleForDevice(
  family: FamilyRecord,
  deviceId: string,
  appId: string
): boolean {
  const device = family.devices.find((d) => d.id === deviceId);
  if (!device) return false;
  const idx = device.apps.findIndex((a) => a.id === appId);
  if (idx === -1) return false;
  const [removed] = device.apps.splice(idx, 1);
  const pkg = removed.packageName.toLowerCase().trim();
  if (!Array.isArray(device.removedPackages)) {
    device.removedPackages = [];
  }
  if (pkg.length > 0 && !device.removedPackages.includes(pkg)) {
    device.removedPackages.push(pkg);
  }
  appendDeviceAudit(device, 'rule_update', `${removed.appName} eltávolítva a listából.`);
  return true;
}

export function resetDailyUsageCounters(family: FamilyRecord, deviceId: string): boolean {
  const device = family.devices.find((d) => d.id === deviceId);
  if (!device) return false;
  device.schedule.usedScreenTimeTodayMinutes = 0;
  for (const app of device.apps) {
    app.usedMinutesToday = 0;
  }
  appendDeviceAudit(device, 'rule_update', 'Napi képernyőidő-számlálók nullázva.');
  return true;
}

/* ==========================================================================
 * A gyerek telefonjának jelzése (heartbeat)
 * ======================================================================== */

export function recordChildHeartbeat(
  family: FamilyRecord,
  deviceId?: string,
  pairingCode?: string,
  minutesIncrement = 0,
  packageName?: string,
  appVersionCode?: number | null,
  appVersionName?: string | null
): { allowed: boolean; blockReason: string | null; device: ChildDevice } | null {
  const device = findDevice(family, deviceId, pairingCode);
  if (!device) return null;

  device.paired = true;
  device.lastHeartbeatAt = Date.now();
  if (typeof appVersionCode === 'number' && Number.isFinite(appVersionCode) && appVersionCode > 0) {
    device.appVersionCode = Math.round(appVersionCode);
  }
  if (typeof appVersionName === 'string' && appVersionName.trim().length > 0) {
    device.appVersionName = appVersionName.trim().slice(0, 24);
  }

  const block = (reason: string) => ({
    allowed: false,
    blockReason: reason,
    device: cloneDevice(device),
  });

  if (device.remoteLock.isLocked) {
    return block(device.remoteLock.reason);
  }

  if (isTimeInBedtime(device.schedule)) {
    return block(
      `Esti pihenőidő aktív (${device.schedule.bedtimeStart} – ${device.schedule.bedtimeEnd}).`
    );
  }

  if (device.schedule.usedScreenTimeTodayMinutes >= effectiveDailyLimitMinutes(device.schedule)) {
    return block('A napi képernyőidő-keret elfogyott.');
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
    if (pkgLower === 'com.google.android.apps.youtube.kids') {
      aliases.add('com.google.android.youtube');
    }

    const app = device.apps.find((a) => aliases.has(a.packageName.toLowerCase()));
    if (app) {
      if (app.status === 'blocked') {
        appendDeviceAudit(
          device,
          'app_blocked',
          `${app.appName} indítása megakadályozva (tiltott alkalmazás).`
        );
        return block(`A szülő letiltotta a(z) ${app.appName} alkalmazást.`);
      }
      if (app.status === 'limited' && app.usedMinutesToday >= app.dailyLimitMinutes) {
        appendDeviceAudit(
          device,
          'app_blocked',
          `${app.appName} napi időkorlátja (${app.dailyLimitMinutes} perc) lejárt.`
        );
        return block(`A(z) ${app.appName} napi ${app.dailyLimitMinutes} perces limitje elfogyott.`);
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
        return block(`A(z) ${app.appName} napi ${app.dailyLimitMinutes} perces limitje elfogyott.`);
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
    return block('A napi képernyőidő-keret elfogyott.');
  }

  return { allowed: true, blockReason: null, device: cloneDevice(device) };
}

/* ==========================================================================
 * Hibabejelentések
 * ======================================================================== */

const MAX_BUG_REPORTS_IN_INDEX = 300;

export function bugReportRowId(id: string): string {
  return `bugreport-${id}`;
}

export async function saveBugReport(input: {
  family: FamilyRecord;
  message: string;
  screenshot: string | null;
  diagnostics: Record<string, unknown>;
  emailStatus: 'sent' | 'pending' | 'failed';
}): Promise<BugReportRecord> {
  const id = crypto.randomUUID();
  const message = String(input.message || '').trim().slice(0, 4000);
  const record: BugReportRecord = {
    id,
    createdAt: Date.now(),
    familySlug: input.family.slug,
    familyName: input.family.name,
    summary: message.replace(/\s+/g, ' ').slice(0, 140),
    hasScreenshot: Boolean(input.screenshot),
    emailStatus: input.emailStatus,
    message,
    screenshot: input.screenshot,
    diagnostics: input.diagnostics,
  };
  await writeRow(bugReportRowId(id), record);
  await updateIndex((index) => {
    index.bugReports.unshift({
      id: record.id,
      createdAt: record.createdAt,
      familySlug: record.familySlug,
      familyName: record.familyName,
      summary: record.summary,
      hasScreenshot: record.hasScreenshot,
      emailStatus: record.emailStatus,
    });
    if (index.bugReports.length > MAX_BUG_REPORTS_IN_INDEX) {
      index.bugReports.length = MAX_BUG_REPORTS_IN_INDEX;
    }
  });
  return record;
}

export async function loadBugReport(id: string): Promise<BugReportRecord | null> {
  const clean = String(id || '').replace(/[^a-zA-Z0-9-]/g, '');
  if (!clean) return null;
  return readRow<BugReportRecord>(bugReportRowId(clean));
}

export async function deleteBugReport(id: string): Promise<boolean> {
  const clean = String(id || '').replace(/[^a-zA-Z0-9-]/g, '');
  if (!clean) return false;
  await deleteRow(bugReportRowId(clean));
  await updateIndex((index) => {
    index.bugReports = index.bugReports.filter((r) => r.id !== clean);
  });
  return true;
}

/* ==========================================================================
 * APK letöltési link
 * ======================================================================== */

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
