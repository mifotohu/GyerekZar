import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Lock, Shield, Smartphone, Unlock, ArrowLeft, Link2 } from 'lucide-react';
import type { AppRule, ChildDevice, FamilyPolicySnapshot } from '../types/parental';
import { childDeviceTickApi, childPinUnlockApi, pairChildDeviceApi } from '../lib/api';
import { effectiveDailyLimitMinutes } from '../lib/schedule';

interface ChildDeviceViewProps {
  family: FamilyPolicySnapshot;
  selectedDeviceId: string;
  onSelectDevice: (deviceId: string) => void;
  wsConnected: boolean;
  onFamilyChange: (next: FamilyPolicySnapshot) => void;
  standalone?: boolean;
  onReturnToParent?: () => void;
}

function formatCountdown(msRemaining: number): string {
  const totalSeconds = Math.max(0, Math.floor(msRemaining / 1000));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export const ChildDeviceView: React.FC<ChildDeviceViewProps> = ({
  family,
  selectedDeviceId,
  onSelectDevice,
  wsConnected,
  onFamilyChange,
  standalone = false,
  onReturnToParent,
}) => {
  const device: ChildDevice =
    family.devices.find((d) => d.id === selectedDeviceId) || family.devices[0];

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [activeApp, setActiveApp] = useState<AppRule | null>(null);
  const [blockBanner, setBlockBanner] = useState<string | null>(null);
  const [unlockPin, setUnlockPin] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [pairingInput, setPairingInput] = useState('');
  const [pairingMsg, setPairingMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [flashUntilMs, setFlashUntilMs] = useState<number | null>(null);
  const triggeredWarningsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setActiveApp(null);
    setBlockBanner(null);
    setFlashUntilMs(null);
    triggeredWarningsRef.current.clear();
  }, [device.id]);

  const remainingMs =
    device.remoteLock.isLocked && device.remoteLock.lockUntil !== null
      ? Math.max(0, device.remoteLock.lockUntil - nowMs)
      : 0;

  const remainingDailyMinutes = Math.max(
    0,
    effectiveDailyLimitMinutes(device.schedule) - device.schedule.usedScreenTimeTodayMinutes
  );

  const isDailyLimitReached = remainingDailyMinutes <= 0;

  const isDeviceLocked = device.remoteLock.isLocked || isDailyLimitReached;

  useEffect(() => {
    if (isDeviceLocked) {
      setActiveApp(null);
      setFlashUntilMs(null);
    }
  }, [isDeviceLocked]);

  useEffect(() => {
    if (isDeviceLocked || remainingDailyMinutes <= 0) {
      return;
    }

    // Re-arm thresholds if parent increased the limit or reset usage
    for (const threshold of [5, 3, 1]) {
      if (remainingDailyMinutes > threshold) {
        triggeredWarningsRef.current.delete(threshold);
      }
    }

    if (remainingDailyMinutes > 5) {
      setFlashUntilMs(null);
      return;
    }

    const milestone = remainingDailyMinutes <= 1 ? 1 : remainingDailyMinutes <= 3 ? 3 : 5;
    if (!triggeredWarningsRef.current.has(milestone)) {
      // Mark bypassed higher milestones as seen so earlier ones don't re-trigger
      for (const t of [5, 3, 1]) {
        if (t >= milestone) {
          triggeredWarningsRef.current.add(t);
        }
      }
      // 4.5 seconds gentle red pulse, then disappear
      setFlashUntilMs(Date.now() + 4_500);
    }
  }, [isDeviceLocked, remainingDailyMinutes]);

  const showLowTimeWarning =
    !isDeviceLocked &&
    remainingDailyMinutes > 0 &&
    remainingDailyMinutes <= 5 &&
    flashUntilMs !== null &&
    nowMs < flashUntilMs;

  const mergeSnapshot = (incoming: FamilyPolicySnapshot): FamilyPolicySnapshot => {
    if (incoming.parent !== null || incoming.devices.length > 1) {
      return incoming;
    }
    const updatedDev = incoming.devices[0];
    if (!updatedDev) return family;
    const exists = family.devices.some((d) => d.id === updatedDev.id);
    return {
      ...family,
      serverTime: incoming.serverTime,
      devices: exists
        ? family.devices.map((d) => (d.id === updatedDev.id ? updatedDev : d))
        : [...family.devices, updatedDev],
    };
  };

  const handlePairByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setPairingMsg(null);
    setBusy(true);
    try {
      const res = await pairChildDeviceApi(pairingInput, 'Böngésző Előnézet');
      onFamilyChange(mergeSnapshot(res.snapshot));
      onSelectDevice(res.device.id);
      setPairingMsg(`Sikeresen csatlakoztatva: ${res.device.deviceName}`);
      setPairingInput('');
    } catch (err) {
      setPairingMsg(err instanceof Error ? err.message : 'Hibás párosító kód.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenApp = async (app: AppRule, simulateMinutes = 5) => {
    setBlockBanner(null);
    setBusy(true);
    try {
      const result = await childDeviceTickApi(
        device.id,
        simulateMinutes,
        app.packageName,
        device.pairingCode
      );
      onFamilyChange(mergeSnapshot(result.snapshot));
      if (!result.allowed) {
        setActiveApp(null);
        setBlockBanner(result.blockReason || 'Az alkalmazás jelenleg blokkolva van.');
      } else {
        const refreshed = result.device.apps.find((a) => a.id === app.id) || app;
        setActiveApp(refreshed);
      }
    } catch (err) {
      setBlockBanner(err instanceof Error ? err.message : 'Szinkronizálási hiba.');
    } finally {
      setBusy(false);
    }
  };

  const handleChildPinUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockError(null);
    setBusy(true);
    try {
      const res = await childPinUnlockApi(device.id, unlockPin, device.pairingCode);
      onFamilyChange(mergeSnapshot(res.snapshot));
      setUnlockPin('');
      setBlockBanner(null);
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : 'Hibás PIN-kód.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={standalone ? 'min-h-screen bg-slate-100 py-8 px-4' : 'space-y-6'}>
      {!standalone && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Gyerek telefon előnézet ({device.childName})
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Itt kipróbálhatja, hogyan jelenik meg a tiltás és a lezárás a gyerek telefonján.
            </p>
          </div>
          {onReturnToParent && (
            <button
              type="button"
              onClick={onReturnToParent}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Vissza
            </button>
          )}
        </section>
      )}

      {standalone && onReturnToParent && (
        <div className="max-w-md mx-auto mb-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onReturnToParent}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" />
            Vissza a Szülői felületre
          </button>
          <span className="text-xs text-slate-500">
            {wsConnected ? 'Élő kapcsolat rendben' : 'Kapcsolódás...'}
          </span>
        </div>
      )}

      {/* Pairing Code & Quick Device Selector */}
      <div className="max-w-[380px] mx-auto mb-4 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600">Kiválasztott telefon:</span>
          <select
            value={device.id}
            onChange={(e) => onSelectDevice(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg"
          >
            {family.devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.deviceName} ({d.childName})
              </option>
            ))}
          </select>
        </div>

        <form onSubmit={handlePairByCode} className="flex items-center gap-2">
          <div className="relative flex-1">
            <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              inputMode="numeric"
              maxLength={8}
              value={pairingInput}
              onChange={(e) => setPairingInput(e.target.value.replace(/\D/g, ''))}
              placeholder="Párosító kód (6-8 számjegy)..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={busy || pairingInput.length < 6}
            className="px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-lg whitespace-nowrap"
          >
            Összekapcsolás
          </button>
        </form>
        {pairingMsg && <div className="text-xs text-blue-700">{pairingMsg}</div>}
      </div>

      {/* Authentic Android Device Frame */}
      <div className="flex justify-center">
        <div className="w-full max-w-[380px] bg-slate-900 rounded-[2.25rem] p-3 border-4 border-slate-800 shadow-lg">
          <div className="bg-white rounded-[1.75rem] overflow-hidden min-h-[620px] flex flex-col">
            {/* Android Status Bar */}
            <div className="px-5 py-2.5 bg-slate-900 text-white text-xs flex items-center justify-between font-mono tabular-nums">
              <span>{new Date(nowMs).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' })}</span>
              <span className="truncate max-w-[160px] text-slate-300">{device.deviceName}</span>
              <span>{wsConnected ? 'AKTÍV' : 'OFFLINE'}</span>
            </div>

            {/* Discreet Upper-Third Low Screen-Time Warning Bar (5 / 3 / 1 min, 10s pulse then hidden) */}
            {showLowTimeWarning && (
              <div className="px-3 pt-2.5 bg-slate-50">
                <div
                  role="status"
                  aria-live="polite"
                  className="w-full px-3.5 py-2 rounded-lg border text-white flex items-center justify-center gap-2 animate-gentle-red-pulse"
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-red-100" />
                  <span className="text-xs font-semibold tracking-tight">
                    {remainingDailyMinutes} perced maradt!
                  </span>
                </div>
              </div>
            )}

            {isDeviceLocked ? (
              <div className="flex-1 bg-slate-950 text-white p-6 flex flex-col justify-between">
                <div className="pt-8 text-center space-y-4">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-400">
                    <Lock className="w-7 h-7" />
                  </div>
                  <h3 className="text-xl font-semibold">Készülék zárolva</h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    {device.remoteLock.isLocked
                      ? device.remoteLock.reason
                      : 'A mai napi képernyőidő-keret elfogyott.'}
                  </p>

                  {device.remoteLock.isLocked && device.remoteLock.lockUntil !== null && (
                    <div className="py-4 px-5 bg-slate-900 border border-slate-800 rounded-xl">
                      <div className="text-xs text-slate-400 mb-1">Feloldásig hátralévő idő</div>
                      <div className="text-3xl font-mono tabular-nums font-semibold text-white">
                        {formatCountdown(remainingMs)}
                      </div>
                    </div>
                  )}
                </div>

                {device.remoteLock.isLocked && (
                  <form onSubmit={handleChildPinUnlock} className="space-y-3 pt-6 border-t border-slate-800">
                    <div className="text-xs text-slate-400 text-center">
                      Szülői feloldás PIN-kóddal
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={8}
                        value={unlockPin}
                        onChange={(e) => {
                          setUnlockError(null);
                          setUnlockPin(e.target.value.replace(/\D/g, ''));
                        }}
                        placeholder="Szülői PIN"
                        className="flex-1 px-3 py-2 text-sm font-mono tabular-nums bg-slate-900 border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
                      >
                        Feloldás
                      </button>
                    </div>
                    {unlockError && (
                      <div className="text-xs text-red-400 text-center">{unlockError}</div>
                    )}
                  </form>
                )}
              </div>
            ) : activeApp ? (
              <div className="flex-1 flex flex-col justify-between p-5 bg-slate-50">
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                    <div>
                      <div className="text-base font-semibold text-slate-900">{activeApp.appName}</div>
                      <div className="text-xs font-mono text-slate-500">{activeApp.packageName}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveApp(null)}
                      className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
                    >
                      Bezárás
                    </button>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                    <div className="text-xs text-slate-500">Alkalmazás használata fut</div>
                    <div className="text-sm text-slate-800">
                      Mai használat:{' '}
                      <span className="font-mono tabular-nums font-semibold">
                        {device.apps.find((a) => a.id === activeApp.id)?.usedMinutesToday ??
                          activeApp.usedMinutesToday}{' '}
                        perc
                      </span>
                      {activeApp.status === 'limited' && (
                        <span className="text-slate-500">
                          {' '}
                          / {activeApp.dailyLimitMinutes} perc limit
                        </span>
                      )}
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleOpenApp(activeApp, 1)}
                        className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition-colors"
                      >
                        +1 perc szimulálása
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleOpenApp(activeApp, 5)}
                        className="py-2 px-3 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg transition-colors"
                      >
                        +5 perc szimulálása
                      </button>
                    </div>
                  </div>
                </div>

                <div className="text-xs text-center text-slate-500 font-mono tabular-nums">
                  Összes mai képernyőidő: {device.schedule.usedScreenTimeTodayMinutes} /{' '}
                  {effectiveDailyLimitMinutes(device.schedule)} perc
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-between p-5 bg-slate-50">
                <div className="space-y-4">
                  <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
                    <div>
                      <div className="text-xs text-slate-500">
                        Hátralévő napi képernyőidő ({device.childName})
                      </div>
                      <div className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                        {Math.max(
                          0,
                          effectiveDailyLimitMinutes(device.schedule) -
                            device.schedule.usedScreenTimeTodayMinutes
                        )}{' '}
                        perc
                      </div>
                    </div>
                    <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                      <Shield className="w-5 h-5" />
                    </div>
                  </div>

                  {blockBanner && (
                    <div
                      role="alert"
                      className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 space-y-1"
                    >
                      <div className="font-semibold flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5" />
                        GyerekZár Blokkolás
                      </div>
                      <div>{blockBanner}</div>
                    </div>
                  )}

                  <div>
                    <div className="text-xs font-medium text-slate-500 mb-2.5">
                      Koppintson egy alkalmazásra a teszteléshez (+5 perc használat)
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {device.apps.map((app) => {
                        const isBlocked =
                          app.status === 'blocked' ||
                          (app.status === 'limited' &&
                            app.usedMinutesToday >= app.dailyLimitMinutes);
                        return (
                          <button
                            key={app.id}
                            type="button"
                            disabled={busy}
                            onClick={() => handleOpenApp(app, 5)}
                            className={`p-3 rounded-xl border text-left transition-colors ${
                              isBlocked
                                ? 'bg-slate-100 border-slate-200 opacity-80 hover:bg-red-50'
                                : 'bg-white border-slate-200 hover:border-blue-400'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-sm font-semibold text-slate-900 truncate">
                                {app.appName}
                              </span>
                              {isBlocked ? (
                                <Lock className="w-3.5 h-3.5 text-red-600 shrink-0" />
                              ) : (
                                <Unlock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                              {app.status === 'blocked'
                                ? 'Tiltva'
                                : app.status === 'limited'
                                  ? `${app.usedMinutesToday}/${app.dailyLimitMinutes}p`
                                  : 'Engedélyezve'}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5" />
                    Kód: {device.pairingCode}
                  </span>
                  <span className="font-mono tabular-nums">
                    {device.schedule.usedScreenTimeTodayMinutes} /{' '}
                    {effectiveDailyLimitMinutes(device.schedule)}p
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
