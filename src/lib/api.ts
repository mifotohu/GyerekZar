import type {
  AdminFamilyRow,
  AndroidFileEntry,
  AppCategory,
  AppFilterStatus,
  AuthStatusResponse,
  BugReportRecord,
  BugReportSummary,
  ChildDevice,
  FamilyPolicySnapshot,
  FamilyPublicInfo,
  FamilyRegistrationResult,
} from '../types/parental';

let onUnauthorized: (() => void) | null = null;

/**
 * Ha a szerver 401-et ad (lejárt vagy érvénytelen munkamenet), az alkalmazás
 * azonnal kiléptet és a PIN-képernyőt mutatja, ahelyett hogy üres adatokkal
 * és végtelen hibákkal próbálkozna tovább.
 */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (res.status === 401 && token) {
    onUnauthorized?.();
    throw new Error('A szülői munkamenet lejárt. Jelentkezzen be újra a PIN-kóddal.');
  }
  if (!res.ok) {
    throw new Error(data.error || `Szerverhiba (${res.status})`);
  }
  return data;
}

export function fetchAuthStatus(
  token: string | null,
  familySlug?: string | null
): Promise<AuthStatusResponse> {
  const qs = familySlug ? `?family=${encodeURIComponent(familySlug)}` : '';
  return requestJson<AuthStatusResponse>(`/api/auth/status${qs}`, { method: 'GET' }, token).then(
    (status) => status
  );
}

/** Egy család nyilvános adatai a /cs/<slug> link alapján. */
export function fetchFamilyInfoApi(slug: string): Promise<FamilyPublicInfo> {
  return requestJson<FamilyPublicInfo>(`/api/families/${encodeURIComponent(slug)}`, {
    method: 'GET',
  });
}

/** Új család regisztrálása. A válasz tartalmazza a család saját linkjét. */
export function registerFamilyApi(payload: {
  familyName: string;
  parentName: string;
  pin: string;
  email?: string;
}): Promise<FamilyRegistrationResult> {
  return requestJson<FamilyRegistrationResult>('/api/families', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function setupInitialPinApi(payload: {
  family: string;
  pin: string;
  name?: string;
  email?: string;
}): Promise<{ token: string }> {
  return requestJson<{ token: string }>('/api/auth/setup-pin', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginWithPinApi(familySlug: string, pin: string): Promise<{ token: string }> {
  return requestJson<{ token: string }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ family: familySlug, pin }),
  });
}

export function changePinApi(
  token: string,
  currentPin: string,
  newPin: string
): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>(
    '/api/pin/change',
    {
      method: 'POST',
      body: JSON.stringify({ currentPin, newPin }),
    },
    token
  );
}

export function fetchFamilyState(token: string): Promise<FamilyPolicySnapshot> {
  return requestJson<FamilyPolicySnapshot>('/api/device/state', { method: 'GET' }, token);
}

export function fetchSingleDeviceApi(params: {
  pairingCode?: string;
  deviceId?: string;
  familySlug?: string;
}): Promise<ChildDevice> {
  const qs = new URLSearchParams();
  if (params.pairingCode) qs.set('pairingCode', params.pairingCode);
  if (params.deviceId) qs.set('deviceId', params.deviceId);
  if (params.familySlug) qs.set('family', params.familySlug);
  return requestJson<ChildDevice>(`/api/device/single?${qs.toString()}`, { method: 'GET' });
}

export function addChildDeviceApi(
  token: string,
  payload: {
    childName: string;
    deviceName: string;
    deviceModel?: string;
    dailyScreenTimeLimitMinutes?: number;
  }
): Promise<{ device: ChildDevice; snapshot: FamilyPolicySnapshot }> {
  return requestJson(
    '/api/devices',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token
  );
}

export function deleteChildDeviceApi(
  token: string,
  deviceId: string
): Promise<FamilyPolicySnapshot> {
  return requestJson<FamilyPolicySnapshot>(
    `/api/devices/${encodeURIComponent(deviceId)}`,
    { method: 'DELETE' },
    token
  );
}

export function triggerRemoteLockApi(
  token: string,
  deviceId: string | 'ALL',
  durationMinutes: number | null,
  reason?: string
): Promise<FamilyPolicySnapshot> {
  return requestJson<FamilyPolicySnapshot>(
    '/api/remote-lock',
    {
      method: 'POST',
      body: JSON.stringify({ deviceId, durationMinutes, reason }),
    },
    token
  );
}

export function clearRemoteLockApi(
  token: string,
  deviceId: string | 'ALL'
): Promise<FamilyPolicySnapshot> {
  return requestJson<FamilyPolicySnapshot>(
    '/api/remote-unlock',
    {
      method: 'POST',
      body: JSON.stringify({ deviceId }),
    },
    token
  );
}

export function updateRulesApi(
  token: string,
  deviceId: string,
  payload: {
    childName?: string;
    deviceName?: string;
    dailyScreenTimeLimitMinutes?: number;
    weekendLimitEnabled?: boolean;
    weekendDailyScreenTimeLimitMinutes?: number;
    emergencyContacts?: Array<{ label: string; phone: string }>;
    allowDialerWhenLocked?: boolean;
    bedtimeEnabled?: boolean;
    bedtimeStart?: string;
    bedtimeEnd?: string;
    defaultLockDurationMinutes?: number;
    lockReason?: string;
  }
): Promise<FamilyPolicySnapshot> {
  return requestJson<FamilyPolicySnapshot>(
    `/api/devices/${encodeURIComponent(deviceId)}/rules`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    token
  );
}

export function resetUsageCountersApi(
  token: string,
  deviceId: string
): Promise<FamilyPolicySnapshot> {
  return requestJson<FamilyPolicySnapshot>(
    `/api/devices/${encodeURIComponent(deviceId)}/reset-usage`,
    { method: 'POST' },
    token
  );
}

export function updateAppRuleApi(
  token: string,
  deviceId: string,
  appId: string,
  updates: { status?: AppFilterStatus; dailyLimitMinutes?: number }
): Promise<FamilyPolicySnapshot> {
  return requestJson<FamilyPolicySnapshot>(
    `/api/devices/${encodeURIComponent(deviceId)}/apps/${encodeURIComponent(appId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(updates),
    },
    token
  );
}

export function addAppRuleApi(
  token: string,
  deviceId: string,
  payload: {
    appName: string;
    packageName: string;
    category: AppCategory;
    status: AppFilterStatus;
    dailyLimitMinutes: number;
  }
): Promise<FamilyPolicySnapshot> {
  return requestJson<FamilyPolicySnapshot>(
    `/api/devices/${encodeURIComponent(deviceId)}/apps`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token
  );
}

export function deleteAppRuleApi(
  token: string,
  deviceId: string,
  appId: string
): Promise<FamilyPolicySnapshot> {
  return requestJson<FamilyPolicySnapshot>(
    `/api/devices/${encodeURIComponent(deviceId)}/apps/${encodeURIComponent(appId)}`,
    { method: 'DELETE' },
    token
  );
}

export function pairChildDeviceApi(
  pairingCode: string,
  deviceModel?: string
): Promise<{ device: ChildDevice; snapshot: FamilyPolicySnapshot }> {
  return requestJson('/api/device/pair', {
    method: 'POST',
    body: JSON.stringify({ pairingCode, deviceModel }),
  });
}

export function childDeviceTickApi(
  deviceId: string,
  minutes: number,
  packageName?: string,
  pairingCode?: string
): Promise<{
  allowed: boolean;
  blockReason: string | null;
  device: ChildDevice;
  snapshot: FamilyPolicySnapshot;
}> {
  return requestJson('/api/device/tick', {
    method: 'POST',
    body: JSON.stringify({ deviceId, minutes, packageName, pairingCode }),
  });
}

export function childPinUnlockApi(
  deviceId: string,
  pin: string,
  pairingCode?: string
): Promise<{ ok: boolean; snapshot: FamilyPolicySnapshot }> {
  return requestJson('/api/device/child-unlock', {
    method: 'POST',
    body: JSON.stringify({ deviceId, pin, pairingCode }),
  });
}

/* --- Hibabejelentés --- */

export function fetchBugReportConfigApi(): Promise<{
  emailConfigured: boolean;
  recipient: string;
}> {
  return requestJson('/api/bug-report/config', { method: 'GET' });
}

export function sendBugReportApi(
  token: string,
  payload: {
    message: string;
    screenshot?: string | null;
    diagnostics?: Record<string, unknown>;
  }
): Promise<{ ok: boolean; id: string; emailStatus: string; recipient: string }> {
  return requestJson(
    '/api/bug-report',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token
  );
}

/* --- Admin --- */

export function adminLoginApi(password: string): Promise<{ token: string }> {
  return requestJson('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export function fetchAdminFamiliesApi(token: string): Promise<{
  serverUrl: string;
  families: AdminFamilyRow[];
  storage: string;
  emailConfigured: boolean;
  bugReportRecipient: string;
}> {
  return requestJson('/api/admin/families', { method: 'GET' }, token);
}

export function setAdminFamilyDisabledApi(
  token: string,
  slug: string,
  disabled: boolean
): Promise<{ ok: boolean; families: AdminFamilyRow[] }> {
  return requestJson(
    `/api/admin/families/${encodeURIComponent(slug)}/disabled`,
    {
      method: 'POST',
      body: JSON.stringify({ disabled }),
    },
    token
  );
}

export function deleteAdminFamilyApi(
  token: string,
  slug: string
): Promise<{ ok: boolean; families: AdminFamilyRow[] }> {
  return requestJson(
    `/api/admin/families/${encodeURIComponent(slug)}`,
    { method: 'DELETE' },
    token
  );
}

export function fetchAdminBugReportsApi(
  token: string
): Promise<{ reports: BugReportSummary[] }> {
  return requestJson('/api/admin/bug-reports', { method: 'GET' }, token);
}

export function fetchAdminBugReportApi(
  token: string,
  id: string
): Promise<BugReportRecord> {
  return requestJson(`/api/admin/bug-reports/${encodeURIComponent(id)}`, { method: 'GET' }, token);
}

export function deleteAdminBugReportApi(
  token: string,
  id: string
): Promise<{ ok: boolean; reports: BugReportSummary[] }> {
  return requestJson(
    `/api/admin/bug-reports/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    token
  );
}

export function fetchApkConfigApi(): Promise<{ apkDownloadUrl: string | null }> {
  return requestJson('/api/apk-config', { method: 'GET' });
}

export function updateApkConfigApi(
  token: string,
  apkDownloadUrl: string
): Promise<{ apkDownloadUrl: string | null }> {
  return requestJson(
    '/api/apk-config',
    {
      method: 'PUT',
      body: JSON.stringify({ apkDownloadUrl }),
    },
    token
  );
}

export function fetchAndroidFilesApi(): Promise<{
  serverUrl: string;
  apkDownloadUrl: string | null;
  files: AndroidFileEntry[];
}> {
  return requestJson('/api/android-files', { method: 'GET' });
}

/**
 * Rendszeres frissítés (lekérdezéssel).
 *
 * A Vercel szerver nélküli környezetében nincs WebSocket, ezért a szülői oldal
 * és a gyerek-előnézet néhány másodpercenként lekérdezi az állapotot. A
 * visszatérési érték leállítja a frissítést.
 */
export function connectPolicySocket(
  auth: { token?: string | null; pairingCode?: string | null; familySlug?: string | null },
  onSnapshot: (snapshot: FamilyPolicySnapshot) => void,
  onStatusChange?: (connected: boolean) => void
): () => void {
  if (!auth.token && !auth.pairingCode) {
    onStatusChange?.(false);
    return () => {};
  }

  let active = true;
  let pollTimer: number | null = null;

  const pollOnce = async () => {
    if (!active) return;
    try {
      if (auth.token) {
        const snapshot = await fetchFamilyState(auth.token);
        if (!active) return;
        onSnapshot(snapshot);
      } else if (auth.pairingCode) {
        const device = await fetchSingleDeviceApi({
          pairingCode: auth.pairingCode,
          familySlug: auth.familySlug || undefined,
        });
        if (!active) return;
        onSnapshot({
          parent: null,
          devices: [device],
          serverTime: Date.now(),
        });
      }
      onStatusChange?.(true);
    } catch {
      if (active) onStatusChange?.(false);
    }
  };

  void pollOnce();
  pollTimer = window.setInterval(() => void pollOnce(), 5000);

  return () => {
    active = false;
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
    }
  };
}
