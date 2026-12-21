import type {
  AndroidFileEntry,
  AppCategory,
  AppFilterStatus,
  AuthStatusResponse,
  ChildDevice,
  FamilyPolicySnapshot,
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

let realtimeSupported: boolean | null = null;

export function fetchAuthStatus(token: string | null): Promise<AuthStatusResponse> {
  return requestJson<AuthStatusResponse>('/api/auth/status', { method: 'GET' }, token).then(
    (status) => {
      if (typeof status.realtime === 'boolean') {
        realtimeSupported = status.realtime;
      }
      return status;
    }
  );
}

export function setupInitialPinApi(payload: {
  pin: string;
  name?: string;
  email?: string;
}): Promise<{ token: string }> {
  return requestJson<{ token: string }>('/api/auth/setup-pin', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginWithPinApi(pin: string): Promise<{ token: string }> {
  return requestJson<{ token: string }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ pin }),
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
}): Promise<ChildDevice> {
  const qs = new URLSearchParams();
  if (params.pairingCode) qs.set('pairingCode', params.pairingCode);
  if (params.deviceId) qs.set('deviceId', params.deviceId);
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
  packageName?: string
): Promise<{
  allowed: boolean;
  blockReason: string | null;
  device: ChildDevice;
  snapshot: FamilyPolicySnapshot;
}> {
  return requestJson('/api/device/tick', {
    method: 'POST',
    body: JSON.stringify({ deviceId, minutes, packageName }),
  });
}

export function childPinUnlockApi(
  deviceId: string,
  pin: string
): Promise<{ ok: boolean; snapshot: FamilyPolicySnapshot }> {
  return requestJson('/api/device/child-unlock', {
    method: 'POST',
    body: JSON.stringify({ deviceId, pin }),
  });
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

export function connectPolicySocket(
  auth: { token?: string | null; pairingCode?: string | null },
  onSnapshot: (snapshot: FamilyPolicySnapshot) => void,
  onStatusChange?: (connected: boolean) => void
): () => void {
  const params = new URLSearchParams();
  if (auth.token) {
    params.set('token', auth.token);
  } else if (auth.pairingCode) {
    params.set('pairingCode', auth.pairingCode);
  } else {
    onStatusChange?.(false);
    return () => {};
  }

  let active = true;
  let ws: WebSocket | null = null;
  let retryTimer: number | null = null;
  let pollTimer: number | null = null;
  let wsEverOpen = false;
  let wsFailures = 0;

  /**
   * Tartalék lekérdezés. Szerver nélküli tárhelyen (Vercel) nincs WebSocket,
   * ezért az oldal rendszeres lekérdezéssel frissül.
   */
  const pollOnce = async () => {
    if (!active) return;
    try {
      if (auth.token) {
        const snapshot = await fetchFamilyState(auth.token);
        onSnapshot(snapshot);
      } else if (auth.pairingCode) {
        const device = await fetchSingleDeviceApi({ pairingCode: auth.pairingCode });
        onSnapshot({
          parent: null,
          devices: [device],
          serverTime: new Date().toISOString(),
        } as FamilyPolicySnapshot);
      }
      onStatusChange?.(true);
    } catch {
      onStatusChange?.(false);
    }
  };

  const startPolling = () => {
    if (pollTimer !== null) return;
    void pollOnce();
    pollTimer = window.setInterval(() => {
      if (!wsEverOpen) void pollOnce();
    }, 5000);
  };

  const connect = () => {
    if (!active) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${proto}//${window.location.host}/ws?${params.toString()}`);

    ws.onopen = () => {
      wsEverOpen = true;
      wsFailures = 0;
      onStatusChange?.(true);
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as {
          event: string;
          payload: FamilyPolicySnapshot;
        };
        if (msg.payload && (msg.event === 'policy:init' || msg.event === 'policy:updated')) {
          onSnapshot(msg.payload);
        }
      } catch {
        // Ignore malformed frames
      }
    };

    ws.onclose = () => {
      if (!active) return;
      wsEverOpen = false;
      wsFailures += 1;
      // Ha a WebSocket nem érhető el (szerver nélküli tárhely), 3 próba után
      // végleg a lekérdezésre váltunk, és nem terheljük tovább a hálózatot.
      if (wsFailures <= 3) {
        retryTimer = window.setTimeout(connect, 3000);
      }
      void pollOnce();
    };

    ws.onerror = () => {
      ws?.close();
    };
  };

  startPolling();
  // Ahol a szerver nem tud WebSocketet (Vercel), ne is próbálkozzunk vele:
  // a lekérdezés enélkül is frissen tartja az oldalt.
  if (realtimeSupported !== false) {
    connect();
  } else {
    onStatusChange?.(true);
  }

  return () => {
    active = false;
    if (retryTimer !== null) {
      window.clearTimeout(retryTimer);
    }
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
    }
    ws?.close();
  };
}
