export type AppFilterStatus = 'allowed' | 'blocked' | 'limited';

export type AppCategory =
  | 'Közösségi'
  | 'Játék'
  | 'Videó'
  | 'Zene'
  | 'Tanulás'
  | 'Kommunikáció'
  | 'Böngésző'
  | 'Egyéb';

export interface AppRule {
  id: string;
  packageName: string;
  appName: string;
  category: AppCategory;
  status: AppFilterStatus;
  dailyLimitMinutes: number;
  usedMinutesToday: number;
}

export interface ScheduleRule {
  bedtimeEnabled: boolean;
  bedtimeStart: string;
  bedtimeEnd: string;
  dailyScreenTimeLimitMinutes: number;
  usedScreenTimeTodayMinutes: number;
  /** Külön napi keret szombatra és vasárnapra. */
  weekendLimitEnabled?: boolean;
  weekendDailyScreenTimeLimitMinutes?: number;
  /** Zárolás alatt is hívható számok (legfeljebb 3), gombként a zárolóképernyőn. */
  emergencyContacts?: EmergencyContact[];
  /** Ha igaz, zárolás alatt a telefonáló alkalmazás szabadon használható. */
  allowDialerWhenLocked?: boolean;
}

export interface EmergencyContact {
  label: string;
  phone: string;
}

export interface RemoteLockState {
  isLocked: boolean;
  lockedAt: number | null;
  lockUntil: number | null;
  durationMinutes: number | null;
  reason: string;
  defaultLockDurationMinutes: number;
}

export interface AuditEvent {
  id: string;
  timestamp: number;
  type: 'lock' | 'unlock' | 'rule_update' | 'app_blocked' | 'pin_change' | 'device_sync';
  message: string;
}

export interface ChildDevice {
  id: string;
  pairingCode: string;
  childName: string;
  deviceName: string;
  deviceModel: string;
  androidVersion: string;
  appVersionCode?: number | null;
  appVersionName?: string | null;
  paired: boolean;
  lastHeartbeatAt: number;
  schedule: ScheduleRule;
  remoteLock: RemoteLockState;
  apps: AppRule[];
  auditLog: AuditEvent[];
  /** A szülő által törölt alkalmazások — ezeket az alapértelmezett lista nem teszi vissza. */
  removedPackages?: string[];
}

export interface ParentProfile {
  name: string;
  email: string;
}

export interface FamilyPolicySnapshot {
  parent: ParentProfile | null;
  devices: ChildDevice[];
  serverTime: number;
  /** Melyik családé ez az állapot (többcsaládos működés). */
  family?: FamilyBrief | null;
}

/** Egy család rövid azonosítása: a link vége és a neve. */
export interface FamilyBrief {
  slug: string;
  name: string;
  disabled?: boolean;
}

/** A /cs/<slug> oldal betöltéséhez szükséges nyilvános adatok. */
export interface FamilyPublicInfo {
  slug: string;
  name: string;
  parentName: string;
  pinConfigured: boolean;
  disabled: boolean;
}

/** Egy új család regisztrációjának eredménye. */
export interface FamilyRegistrationResult {
  slug: string;
  name: string;
  familyUrl: string;
  token: string;
}

/** Egy sor az admin oldal család-listájában. */
export interface AdminFamilyRow {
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

/** Hibabejelentés az admin listában. */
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
  screenshot: string | null;
  diagnostics: Record<string, unknown>;
}

export interface AuthStatusResponse {
  /** Igaz: a szerver a többcsaládos változatot futtatja. */
  multiFamily?: boolean;
  /** Be van-e állítva admin jelszó a szerveren. */
  adminConfigured?: boolean;
  familyCount?: number;
  /** A kért (vagy a munkamenethez tartozó) család. */
  family?: FamilyBrief | null;
  pinConfigured: boolean;
  usingEnvOverride: boolean;
  authenticated: boolean;
  parent: ParentProfile | null;
  serverUrl?: string;
  apkDownloadUrl?: string | null;
  latestApkVersionCode?: number;
  latestApkVersionName?: string;
  /** false: a szerveren nincs WebSocket (Vercel), a böngésző lekérdezéssel frissít. */
  realtime?: boolean;
}

export interface AndroidFileEntry {
  path: string;
  language: 'kotlin' | 'xml' | 'gradle' | 'markdown' | 'properties';
  description: string;
  content: string;
}
