import React, { useEffect, useState } from 'react';
import { Lock, Unlock, Clock, ShieldAlert, Link2 } from 'lucide-react';
import type { ChildDevice, FamilyPolicySnapshot } from '../types/parental';
import { clearRemoteLockApi, triggerRemoteLockApi } from '../lib/api';

interface OverviewLockPanelProps {
  token: string;
  device: ChildDevice;
  totalDevicesCount: number;
  wsConnected: boolean;
  onFamilyChange: (next: FamilyPolicySnapshot) => void;
  onOpenInstallGuide: () => void;
}

const DURATION_PRESETS: Array<{ label: string; minutes: number | null }> = [
  { label: '15 perc', minutes: 15 },
  { label: '30 perc', minutes: 30 },
  { label: '60 perc', minutes: 60 },
  { label: '120 perc', minutes: 120 },
  { label: 'Feloldásig', minutes: null },
];

function formatCountdown(msRemaining: number): string {
  const totalSeconds = Math.max(0, Math.floor(msRemaining / 1000));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

function formatTime(epochMs: number): string {
  return new Date(epochMs).toLocaleTimeString('hu-HU', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export const OverviewLockPanel: React.FC<OverviewLockPanelProps> = ({
  token,
  device,
  totalDevicesCount,
  wsConnected,
  onFamilyChange,
  onOpenInstallGuide,
}) => {
  const [selectedPreset, setSelectedPreset] = useState<number | null>(
    device.remoteLock.defaultLockDurationMinutes ?? 30
  );
  const [customMinutes, setCustomMinutes] = useState<string>(
    String(device.remoteLock.defaultLockDurationMinutes ?? 30)
  );
  const [useCustom, setUseCustom] = useState(false);
  const [reason, setReason] = useState(device.remoteLock.reason);
  const [applyToAll, setApplyToAll] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setReason(device.remoteLock.reason);
    setSelectedPreset(device.remoteLock.defaultLockDurationMinutes ?? 30);
    setCustomMinutes(String(device.remoteLock.defaultLockDurationMinutes ?? 30));
  }, [device.id, device.remoteLock.reason, device.remoteLock.defaultLockDurationMinutes]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const remainingMs =
    device.remoteLock.isLocked && device.remoteLock.lockUntil !== null
      ? Math.max(0, device.remoteLock.lockUntil - nowMs)
      : 0;

  const allowedCount = device.apps.filter((a) => a.status === 'allowed').length;
  const limitedCount = device.apps.filter((a) => a.status === 'limited').length;
  const blockedCount = device.apps.filter((a) => a.status === 'blocked').length;

  const screenPct = Math.min(
    100,
    Math.round(
      (device.schedule.usedScreenTimeTodayMinutes /
        Math.max(1, device.schedule.dailyScreenTimeLimitMinutes)) *
        100
    )
  );

  const handleLock = async () => {
    setError(null);
    let durationToSend: number | null = selectedPreset;
    if (useCustom) {
      const parsed = Number(customMinutes);
      if (!Number.isFinite(parsed) || parsed < 1 || parsed > 1440) {
        setError('Az egyedi zárolási időtartam 1 és 1440 perc között legyen.');
        return;
      }
      durationToSend = Math.round(parsed);
    }

    setSubmitting(true);
    try {
      const updated = await triggerRemoteLockApi(
        token,
        applyToAll ? 'ALL' : device.id,
        durationToSend,
        reason
      );
      onFamilyChange(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nem sikerült a zárolás elindítása.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlock = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const updated = await clearRemoteLockApi(token, applyToAll ? 'ALL' : device.id);
      onFamilyChange(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nem sikerült a feloldás.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Plain-Language Pairing Banner */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <Link2 className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900">
              Telefon összekapcsolása ({device.childName} — {device.deviceName})
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Nyissa meg a GyerekZár alkalmazást {device.childName} telefonján, és írja be ezt a
              6 jegyű kódot.{' '}
              <button
                type="button"
                onClick={onOpenInstallGuide}
                className="text-blue-700 font-medium underline underline-offset-2 hover:text-blue-800"
              >
                Részletes telefonos beállítási útmutató megnyitása
              </button>
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-start gap-4 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg shrink-0">
          <div>
            <div className="text-[11px] font-medium text-slate-500">Összekapcsoló kód</div>
            <div className="text-xl font-mono tabular-nums font-bold tracking-widest text-slate-900">
              {device.pairingCode}
            </div>
          </div>
          <div className="text-xs text-slate-600 border-l border-slate-200 pl-3">
            {device.paired ? 'Összekapcsolva' : 'Várakozás a telefonra'}
          </div>
        </div>
      </section>

      {/* Primary Focal Panel: Remote Lock & Lock Duration */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>{device.deviceName}</span>
              <span aria-hidden="true">·</span>
              <span>{device.deviceModel}</span>
              <span aria-hidden="true">·</span>
              <span>{wsConnected ? 'Élő kapcsolat rendben' : 'Kapcsolódás...'}</span>
            </div>
            <h2 className="text-xl font-semibold text-slate-900">
              Telefon távoli lezárása és zárolási idő beállítása
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Egy gombnyomással lezárhatja {device.childName} telefonját a kiválasztott időtartamra.
              A képernyő azonnal elsötétül, és csak az idő letelte után vagy szülői feloldással
              használható újra.
            </p>
          </div>

          <div className="flex items-center gap-4 px-5 py-4 bg-slate-50 border border-slate-200 rounded-lg shrink-0">
            <div
              className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                device.remoteLock.isLocked
                  ? 'bg-red-100 text-red-700'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {device.remoteLock.isLocked ? (
                <Lock className="w-5 h-5" />
              ) : (
                <Unlock className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Telefon állapota</div>
              <div
                className={`text-base font-semibold ${
                  device.remoteLock.isLocked ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                {device.remoteLock.isLocked ? 'Zárolva' : 'Használható'}
              </div>
              {device.remoteLock.isLocked && (
                <div className="text-xs font-mono tabular-nums text-slate-600 mt-0.5">
                  {device.remoteLock.lockUntil !== null
                    ? `Hátralévő idő: ${formatCountdown(remainingMs)}`
                    : 'Kézi feloldásig zárolva'}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200 mt-6 pt-6 space-y-5">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Mennyi időre legyen lezárva a telefon?
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {DURATION_PRESETS.map((preset) => {
                const isActive = !useCustom && selectedPreset === preset.minutes;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setUseCustom(false);
                      setSelectedPreset(preset.minutes);
                    }}
                    className={`px-3.5 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setUseCustom(true)}
                className={`px-3.5 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  useCustom
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Egyedi perc
              </button>

              {useCustom && (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={customMinutes}
                    onChange={(e) => setCustomMinutes(e.target.value)}
                    aria-label="Egyedi zárolási időtartam percekben"
                    className="w-24 px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <span className="text-sm text-slate-600">perc</span>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-end">
            <div className="lg:col-span-2 space-y-2">
              <label htmlFor="lock-reason" className="block text-sm font-medium text-slate-700">
                Üzenet, ami megjelenik a gyerek lezárt kijelzőjén
              </label>
              <input
                id="lock-reason"
                type="text"
                maxLength={160}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Pl.: Ideje aludni vagy leckét írni."
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {totalDevicesCount > 1 && (
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyToAll}
                    onChange={(e) => setApplyToAll(e.target.checked)}
                    className="rounded border-slate-300 accent-blue-700"
                  />
                  Az összes gyerek telefonjára egyszerre ({totalDevicesCount} készülék)
                </label>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={handleLock}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Lock className="w-4 h-4" />
                {device.remoteLock.isLocked ? 'Időtartam frissítése' : 'Telefon lezárása most'}
              </button>
              {device.remoteLock.isLocked && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleUnlock}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Unlock className="w-4 h-4" />
                  Feloldás
                </button>
              )}
            </div>
          </div>

          {error && (
            <div role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
              {error}
            </div>
          )}
        </div>
      </section>

      {/* 4-column Summary Metrics Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Napi képernyőidő ({device.childName})</div>
          <div className="mt-2 flex items-baseline gap-1.5 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-slate-900">
              {device.schedule.usedScreenTimeTodayMinutes}
            </span>
            <span className="text-sm text-slate-500">
              / {device.schedule.dailyScreenTimeLimitMinutes} perc
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all ${
                screenPct >= 95 ? 'bg-red-600' : screenPct >= 75 ? 'bg-amber-600' : 'bg-blue-700'
              }`}
              style={{ width: `${screenPct}%` }}
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Alkalmazások állapota</div>
          <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-slate-900">{device.apps.length}</span>
            <span className="text-sm text-slate-500">alkalmazás</span>
          </div>
          <div className="mt-2 text-xs text-slate-600">
            {allowedCount} engedélyezett · {limitedCount} időkorlátos · {blockedCount} tiltott
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Esti pihenőidő</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-900">
            {device.schedule.bedtimeStart} – {device.schedule.bedtimeEnd}
          </div>
          <div className="mt-2 text-xs text-slate-600">
            {device.schedule.bedtimeEnabled ? 'Automatikus éjszakai zár bekapcsolva' : 'Kikapcsolva'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Utolsó kapcsolat a telefonnal</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-900">
            {formatTime(device.lastHeartbeatAt)}
          </div>
          <div className="mt-2 text-xs text-slate-600">{device.deviceModel}</div>
        </div>
      </section>

      {/* Activity Log */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">
            Legutóbbi események — {device.deviceName}
          </h3>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {device.auditLog.length} bejegyzés
          </span>
        </div>

        {device.auditLog.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            Még nem történt rögzített esemény ezen a telefonon.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {device.auditLog.slice(0, 10).map((evt) => (
              <div
                key={evt.id}
                className="px-6 py-3 flex items-center justify-between gap-4 text-sm hover:bg-slate-50"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {evt.type === 'lock' || evt.type === 'app_blocked' ? (
                    <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
                  ) : (
                    <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span className="text-slate-800 truncate">{evt.message}</span>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                  {formatTime(evt.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
