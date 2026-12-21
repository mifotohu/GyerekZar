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
}

export interface AuthStatusResponse {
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
