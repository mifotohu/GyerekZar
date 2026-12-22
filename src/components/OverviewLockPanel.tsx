import React, { useEffect, useState } from 'react';
import { Check, Clock, Copy, Lock, ShieldAlert, Unlock } from 'lucide-react';
import type { ChildDevice, FamilyPolicySnapshot } from '../types/parental';
import { clearRemoteLockApi, triggerRemoteLockApi } from '../lib/api';
import { effectiveDailyLimitMinutes } from '../lib/schedule';

interface OverviewLockPanelProps {
  token: string;
  device: ChildDevice;
  totalDevicesCount: number;
  serverUrl: string;
  wsConnected: boolean;
  onFamilyChange: (next: FamilyPolicySnapshot) => void;
  onOpenInstallGuide: () => void;
}

const DURATION_PRESETS: Array<{ label: string; minutes: number | null }> = [
  { label: '15 perc', minutes: 15 },
  { label: '30 perc', minutes: 30 },
  { label: '1 óra', minutes: 60 },
  { label: '2 óra', minutes: 120 },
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
  });
}

export const OverviewLockPanel: React.FC<OverviewLockPanelProps> = ({
  token,
  device,
  totalDevicesCount,
  serverUrl,
  wsConnected,
  onFamilyChange,
  onOpenInstallGuide,
}) => {
  const [selectedPreset, setSelectedPreset] = useState<number | null>(
    device.remoteLock.defaultLockDurationMinutes ?? 30
  );
  const [reason, setReason] = useState(device.remoteLock.reason);
  const [applyToAll, setApplyToAll] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'code' | 'url' | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setReason(device.remoteLock.reason);
    setSelectedPreset(device.remoteLock.defaultLockDurationMinutes ?? 30);
  }, [device.id, device.remoteLock.reason, device.remoteLock.defaultLockDurationMinutes]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const copyValue = async (key: 'code' | 'url', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 2000);
  };

  const remainingMs =
    device.remoteLock.isLocked && device.remoteLock.lockUntil !== null
      ? Math.max(0, device.remoteLock.lockUntil - nowMs)
      : 0;

  const blockedCount = device.apps.filter((a) => a.status === 'blocked').length;
  const limitedCount = device.apps.filter((a) => a.status === 'limited').length;

  const screenPct = Math.min(
    100,
    Math.round(
      (device.schedule.usedScreenTimeTodayMinutes /
        Math.max(1, effectiveDailyLimitMinutes(device.schedule))) *
        100
    )
  );

  const handleLock = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const updated = await triggerRemoteLockApi(
        token,
        applyToAll ? 'ALL' : device.id,
        selectedPreset,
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

  const cleanServerUrl = serverUrl.replace(/\/+$/, '');
  const isPrivateDevHost = cleanServerUrl.includes('ais-dev-');

  return (
    <div className="space-y-6">
      {/* Clear Pairing Prompt (prominent when NOT paired yet) */}
      {!device.paired && (
        <section className="bg-white border border-blue-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900">
                Kapcsolja össze {device.childName} telefonját
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {isPrivateDevHost
                  ? 'Előbb tegye közzé az appot a jobb felső Publish gombbal, majd nyissa meg a publikus címet, és ott végezze el a párosítást.'
                  : 'Ez a telefon még nincs összekapcsolva. Nyissa meg rajta a GyerekZár appot, és adja meg a lenti párosító kódot (ha kell, a kapcsolódási címet is).'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenInstallGuide}
              className="text-sm font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0 self-start"
            >
              Telepítési útmutató →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Párosító kód ({device.childName})</span>
                <button
                  type="button"
                  onClick={() => copyValue('code', device.pairingCode)}
                  className="inline-flex items-center gap-1 text-blue-700 font-medium hover:underline"
                >
                  {copiedKey === 'code' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'code' ? 'Másolva' : 'Másolás'}
                </button>
              </div>
              <div className="px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-2xl font-mono tabular-nums font-bold tracking-[0.25em] text-slate-900">
                {device.pairingCode}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Kapcsolódási cím (szervercím)</span>
                {!isPrivateDevHost && (
                  <button
                    type="button"
                    onClick={() => copyValue('url', cleanServerUrl)}
                    className="inline-flex items-center gap-1 text-blue-700 font-medium hover:underline"
                  >
                    {copiedKey === 'url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'url' ? 'Másolva' : 'Másolás'}
                  </button>
                )}
              </div>
              {isPrivateDevHost ? (
                <div className="px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 leading-relaxed">
                  Még nem publikus. A <strong>Publish</strong> gomb megnyomása után itt a működő
                  nyilvános cím jelenik meg.
                </div>
              ) : (
                <div className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 break-all">
                  {cleanServerUrl}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Primary Focal Control: Remote Lock */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
              <span>{device.deviceName}</span>
              <span aria-hidden="true">·</span>
              <span>{device.paired ? 'Összekapcsolva' : 'Nincs párosítva'}</span>
              <span aria-hidden="true">·</span>
              <span>{wsConnected ? 'Élő kapcsolat' : 'Kapcsolódás...'}</span>
              {device.appVersionName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">v{device.appVersionName}</span>
                </>
              )}
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              {device.remoteLock.isLocked
                ? `${device.childName} telefonja zárolva van`
                : `${device.childName} telefonja használható`}
            </h2>
            {device.remoteLock.isLocked && (
              <p className="text-sm font-mono tabular-nums text-red-700">
                {device.remoteLock.lockUntil !== null
                  ? `Hátralévő zárolási idő: ${formatCountdown(remainingMs)}`
                  : 'Kézi feloldásig zárolva'}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {device.remoteLock.isLocked ? (
              <button
                type="button"
                disabled={submitting}
                onClick={handleUnlock}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                <Unlock className="w-4 h-4" />
                Feloldás most
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleLock}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                <Lock className="w-4 h-4" />
                Zárolás most
              </button>
            )}
          </div>
        </div>

        <div className="border-t border-slate-100 pt-5 space-y-4">
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-600">Zárolás időtartama</div>
            <div className="flex flex-wrap items-center gap-2">
              {DURATION_PRESETS.map((preset) => {
                const isActive = selectedPreset === preset.minutes;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setSelectedPreset(preset.minutes)}
                    className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
              {device.remoteLock.isLocked && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleLock}
                  className="px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Időtartam frissítése
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="lock-reason" className="block text-xs font-medium text-slate-600">
              Üzenet a gyerek képernyőjén
            </label>
            <input
              id="lock-reason"
              type="text"
              maxLength={160}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Pl.: Ideje aludni vagy leckét írni."
              className="w-full max-w-xl px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {totalDevicesCount > 1 && (
              <label className="flex items-center gap-2 text-xs text-slate-600 pt-1 cursor-pointer w-fit">
                <input
                  type="checkbox"
                  checked={applyToAll}
                  onChange={(e) => setApplyToAll(e.target.checked)}
                  className="rounded border-slate-300 accent-blue-700"
                />
                Minden gyerek telefonjára egyszerre ({totalDevicesCount} készülék)
              </label>
            )}
          </div>

          {error && (
            <div role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
              {error}
            </div>
          )}
        </div>
      </section>

      {/* 3 Simple Summary Numbers */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Mai képernyőidő</div>
          <div className="mt-2 flex items-baseline gap-1.5 font-mono tabular-nums">
            <span className="text-2xl font-bold text-slate-900">
              {device.schedule.usedScreenTimeTodayMinutes}
            </span>
            <span className="text-sm text-slate-500">
              / {effectiveDailyLimitMinutes(device.schedule)} perc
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
          <div className="text-xs font-medium text-slate-500">Szűrt alkalmazások</div>
          <div className="mt-2 flex items-baseline gap-1.5 font-mono tabular-nums">
            <span className="text-2xl font-bold text-slate-900">{blockedCount}</span>
            <span className="text-sm text-slate-500">tiltva</span>
          </div>
          <div className="mt-2 text-xs text-slate-600">
            {limitedCount} időkorlátos alkalmazás
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Esti alvásidő</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {device.schedule.bedtimeStart} – {device.schedule.bedtimeEnd}
          </div>
          <div className="mt-2 text-xs text-slate-600">
            {device.schedule.bedtimeEnabled ? 'Automatikus zár aktív' : 'Kikapcsolva'}
          </div>
        </div>
      </section>

      {/* Quiet Recent Events */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Legutóbbi események</h3>
          {device.paired && (
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              Kód: {device.pairingCode}
            </span>
          )}
        </div>

        {device.auditLog.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-slate-500">
            Még nincs rögzített esemény.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {device.auditLog.slice(0, 6).map((evt) => (
              <div
                key={evt.id}
                className="px-5 py-3 flex items-center justify-between gap-4 text-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {evt.type === 'lock' || evt.type === 'app_blocked' ? (
                    <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
                  ) : (
                    <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span className="text-slate-700 truncate">{evt.message}</span>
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
