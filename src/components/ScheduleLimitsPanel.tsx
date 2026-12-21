import React, { useEffect, useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import type { ChildDevice, FamilyPolicySnapshot } from '../types/parental';
import { resetUsageCountersApi, updateRulesApi } from '../lib/api';

interface ScheduleLimitsPanelProps {
  token: string;
  device: ChildDevice;
  onFamilyChange: (next: FamilyPolicySnapshot) => void;
}

export const ScheduleLimitsPanel: React.FC<ScheduleLimitsPanelProps> = ({
  token,
  device,
  onFamilyChange,
}) => {
  const [childName, setChildName] = useState(device.childName);
  const [deviceName, setDeviceName] = useState(device.deviceName);
  const [dailyLimit, setDailyLimit] = useState(device.schedule.dailyScreenTimeLimitMinutes);
  const [weekendLimitEnabled, setWeekendLimitEnabled] = useState(
    device.schedule.weekendLimitEnabled === true
  );
  const [weekendLimit, setWeekendLimit] = useState(
    device.schedule.weekendDailyScreenTimeLimitMinutes ??
      device.schedule.dailyScreenTimeLimitMinutes
  );
  const [bedtimeEnabled, setBedtimeEnabled] = useState(device.schedule.bedtimeEnabled);
  const [bedtimeStart, setBedtimeStart] = useState(device.schedule.bedtimeStart);
  const [bedtimeEnd, setBedtimeEnd] = useState(device.schedule.bedtimeEnd);
  const [defaultLockMinutes, setDefaultLockMinutes] = useState(
    device.remoteLock.defaultLockDurationMinutes
  );
  const [allowDialerWhenLocked, setAllowDialerWhenLocked] = useState(
    device.schedule.allowDialerWhenLocked === true
  );
  const [emergencyContacts, setEmergencyContacts] = useState<Array<{ label: string; phone: string }>>(
    () => {
      const stored = device.schedule.emergencyContacts ?? [];
      const rows = stored.map((c) => ({ label: c.label, phone: c.phone }));
      while (rows.length < 3) rows.push({ label: '', phone: '' });
      return rows.slice(0, 3);
    }
  );

  const updateContact = (index: number, field: 'label' | 'phone', value: string) => {
    setEmergencyContacts((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    );
  };
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setChildName(device.childName);
    setDeviceName(device.deviceName);
    setDailyLimit(device.schedule.dailyScreenTimeLimitMinutes);
    setWeekendLimitEnabled(device.schedule.weekendLimitEnabled === true);
    setWeekendLimit(
      device.schedule.weekendDailyScreenTimeLimitMinutes ??
        device.schedule.dailyScreenTimeLimitMinutes
    );
    setBedtimeEnabled(device.schedule.bedtimeEnabled);
    setBedtimeStart(device.schedule.bedtimeStart);
    setBedtimeEnd(device.schedule.bedtimeEnd);
    setDefaultLockMinutes(device.remoteLock.defaultLockDurationMinutes);
    setAllowDialerWhenLocked(device.schedule.allowDialerWhenLocked === true);
    const stored = device.schedule.emergencyContacts ?? [];
    const rows = stored.map((c) => ({ label: c.label, phone: c.phone }));
    while (rows.length < 3) rows.push({ label: '', phone: '' });
    setEmergencyContacts(rows.slice(0, 3));
  }, [
    device.id,
    device.childName,
    device.deviceName,
    device.schedule.dailyScreenTimeLimitMinutes,
    device.schedule.weekendLimitEnabled,
    device.schedule.weekendDailyScreenTimeLimitMinutes,
    device.schedule.bedtimeEnabled,
    device.schedule.bedtimeStart,
    device.schedule.bedtimeEnd,
    device.remoteLock.defaultLockDurationMinutes,
  ]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const updated = await updateRulesApi(token, device.id, {
        childName,
        deviceName,
        dailyScreenTimeLimitMinutes: dailyLimit,
        weekendLimitEnabled,
        weekendDailyScreenTimeLimitMinutes: weekendLimit,
        bedtimeEnabled,
        bedtimeStart,
        bedtimeEnd,
        defaultLockDurationMinutes: defaultLockMinutes,
        allowDialerWhenLocked,
        emergencyContacts: emergencyContacts.filter(
          (c) => c.label.trim().length > 0 && c.phone.trim().length >= 3
        ),
      });
      onFamilyChange(updated);
      setMessage('A képernyőidő és ütemezési szabályok mentve, szinkronizálva az eszközre.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nem sikerült a szabályok mentése.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetUsage = async () => {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const updated = await resetUsageCountersApi(token, device.id);
      onFamilyChange(updated);
      setMessage('A mai képernyőidő-számlálók nullázva.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nem sikerült a számlálók nullázása.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Képernyőidő-korlát és pihenőidő — {device.deviceName}
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Ha a beállított napi időkeret elfogy, a gyerek telefonja automatikusan zárolja az
              alkalmazásokat.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleResetUsage}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Mai számlálók nullázása
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <label htmlFor="child-name" className="block text-sm font-medium text-slate-700 mb-1.5">
              Gyerek neve
            </label>
            <input
              id="child-name"
              type="text"
              maxLength={40}
              value={childName}
              onChange={(e) => setChildName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="device-name" className="block text-sm font-medium text-slate-700 mb-1.5">
              Készülék elnevezése
            </label>
            <input
              id="device-name"
              type="text"
              maxLength={48}
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="default-lock-min"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Alapértelmezett távoli zárolás (perc)
            </label>
            <input
              id="default-lock-min"
              type="number"
              min={1}
              max={1440}
              value={defaultLockMinutes}
              onChange={(e) => setDefaultLockMinutes(Number(e.target.value))}
              className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="border-t border-slate-200 pt-6 space-y-4">
          <div className="flex items-center justify-between">
            <label htmlFor="daily-limit-range" className="text-sm font-medium text-slate-700">
              Napi maximális képernyőidő
            </label>
            <span className="text-base font-semibold font-mono tabular-nums text-blue-700">
              {dailyLimit} perc ({(dailyLimit / 60).toFixed(1)} óra)
            </span>
          </div>
          <input
            id="daily-limit-range"
            type="range"
            min={15}
            max={360}
            step={15}
            value={dailyLimit}
            onChange={(e) => setDailyLimit(Number(e.target.value))}
            className="w-full accent-blue-700"
          />
          <div className="flex flex-wrap gap-2">
            {[30, 60, 90, 120, 180, 240].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setDailyLimit(val)}
                className={`px-3 py-1.5 text-xs font-mono tabular-nums rounded-lg border transition-colors ${
                  dailyLimit === val
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {val} perc
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-slate-200 pt-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-900">
                Külön hétvégi keret (szombat–vasárnap)
              </div>
              <div className="text-xs text-slate-500">
                Ha ki van kapcsolva, hétvégén is a fenti napi keret érvényes.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={weekendLimitEnabled}
              onClick={() => setWeekendLimitEnabled((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                weekendLimitEnabled ? 'bg-blue-700' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  weekendLimitEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {weekendLimitEnabled && (
            <>
              <div className="flex items-center justify-between">
                <label htmlFor="weekend-limit-range" className="text-sm font-medium text-slate-700">
                  Hétvégi napi képernyőidő
                </label>
                <span className="text-base font-semibold font-mono tabular-nums text-blue-700">
                  {weekendLimit} perc ({(weekendLimit / 60).toFixed(1)} óra)
                </span>
              </div>
              <input
                id="weekend-limit-range"
                type="range"
                min={15}
                max={360}
                step={15}
                value={weekendLimit}
                onChange={(e) => setWeekendLimit(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
              <div className="flex flex-wrap gap-2">
                {[60, 90, 120, 180, 240, 300].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setWeekendLimit(val)}
                    className={`px-3 py-1.5 text-xs font-mono tabular-nums rounded-lg border transition-colors ${
                      weekendLimit === val
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {val} perc
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="border-t border-slate-200 pt-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-900">Esti pihenőidő (automatikus zár)</div>
              <div className="text-xs text-slate-500">
                A megadott idősávban minden nem rendszeralkalmazás zárolva lesz.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={bedtimeEnabled}
              onClick={() => setBedtimeEnabled((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                bedtimeEnabled ? 'bg-blue-700' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  bedtimeEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="bedtime-start" className="block text-xs font-medium text-slate-600 mb-1">
                Zárolás kezdete
              </label>
              <input
                id="bedtime-start"
                type="time"
                disabled={!bedtimeEnabled}
                value={bedtimeStart}
                onChange={(e) => setBedtimeStart(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div>
              <label htmlFor="bedtime-end" className="block text-xs font-medium text-slate-600 mb-1">
                Feloldás reggel
              </label>
              <input
                id="bedtime-end"
                type="time"
                disabled={!bedtimeEnabled}
                value={bedtimeEnd}
                onChange={(e) => setBedtimeEnd(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-6 space-y-4">
          <div>
            <div className="text-sm font-medium text-slate-900">Hívás zárolás alatt</div>
            <div className="text-xs text-slate-500">
              Zárolt készüléken a gyerek mindig tud hívást fogadni. Itt állíthatja be, kit tudjon
              felhívni: a megadott nevek gombként jelennek meg a zárolóképernyőn.
            </div>
          </div>

          <div className="space-y-3">
            {emergencyContacts.map((contact, index) => (
              <div key={index} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                <input
                  type="text"
                  value={contact.label}
                  maxLength={16}
                  onChange={(e) => updateContact(index, 'label', e.target.value)}
                  placeholder={index === 0 ? 'Anya' : index === 1 ? 'Apa' : 'Nagyi'}
                  aria-label={`${index + 1}. gyorshívó neve`}
                  className="sm:col-span-2 px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="tel"
                  value={contact.phone}
                  maxLength={20}
                  onChange={(e) => updateContact(index, 'phone', e.target.value)}
                  placeholder="+36301234567"
                  aria-label={`${index + 1}. gyorshívó telefonszáma`}
                  className="sm:col-span-3 px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                />
              </div>
            ))}
            <p className="text-xs text-slate-500">
              Legfeljebb három szám. Névjegy-hozzáférés nem kell hozzá; a szám akkor is működik, ha
              nincs elmentve a gyerek telefonján.
            </p>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-900">
                Telefonáló alkalmazás engedélyezése zárolás alatt
              </div>
              <div className="text-xs text-slate-500">
                Bekapcsolva a gyerek zárolás alatt bárkit felhívhat — mást nem tud használni.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={allowDialerWhenLocked}
              onClick={() => setAllowDialerWhenLocked((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                allowDialerWhenLocked ? 'bg-blue-700' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  allowDialerWhenLocked ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        {message && (
          <div className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5">
            {message}
          </div>
        )}
        {error && (
          <div role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
            {error}
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Mentés...' : 'Szabályok mentése'}
          </button>
        </div>
      </section>
    </form>
  );
};
