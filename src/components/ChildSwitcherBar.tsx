import React, { useState } from 'react';
import { Lock, Plus, Smartphone, Trash2, X } from 'lucide-react';
import type { ChildDevice, FamilyPolicySnapshot } from '../types/parental';
import { addChildDeviceApi, deleteChildDeviceApi } from '../lib/api';
import { effectiveDailyLimitMinutes } from '../lib/schedule';

interface ChildSwitcherBarProps {
  token: string;
  devices: ChildDevice[];
  selectedDeviceId: string;
  onSelectDevice: (deviceId: string) => void;
  onFamilyChange: (next: FamilyPolicySnapshot, selectId?: string) => void;
}

export const ChildSwitcherBar: React.FC<ChildSwitcherBarProps> = ({
  token,
  devices,
  selectedDeviceId,
  onSelectDevice,
  onFamilyChange,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [childName, setChildName] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [deviceModel, setDeviceModel] = useState('');
  const [dailyLimit, setDailyLimit] = useState('120');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await addChildDeviceApi(token, {
        childName,
        deviceName,
        deviceModel: deviceModel || undefined,
        dailyScreenTimeLimitMinutes: Number(dailyLimit) || 120,
      });
      onFamilyChange(res.snapshot, res.device.id);
      setChildName('');
      setDeviceName('');
      setDeviceModel('');
      setShowAddForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nem sikerült a készülék hozzáadása.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, deviceId: string) => {
    e.stopPropagation();
    setError(null);
    setBusy(true);
    try {
      const next = await deleteChildDeviceApi(token, deviceId);
      const nextSelected =
        deviceId === selectedDeviceId ? next.devices[0]?.id : selectedDeviceId;
      onFamilyChange(next, nextSelected);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nem sikerült a készülék törlése.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mb-6 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {devices.map((dev) => {
            const isSelected = dev.id === selectedDeviceId;
            return (
              <div
                key={dev.id}
                onClick={() => onSelectDevice(dev.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectDevice(dev.id);
                  }
                }}
                className={`group w-full sm:w-auto flex items-center justify-between sm:justify-start gap-3 px-4 py-2.5 rounded-xl border cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-white border-blue-700 ring-1 ring-blue-700'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      dev.remoteLock.isLocked
                        ? 'bg-red-50 text-red-600'
                        : isSelected
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {dev.remoteLock.isLocked ? (
                      <Lock className="w-4 h-4" />
                    ) : (
                      <Smartphone className="w-4 h-4" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {dev.childName}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <span className="font-mono tabular-nums">
                        {dev.schedule.usedScreenTimeTodayMinutes}/{effectiveDailyLimitMinutes(dev.schedule)}p
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          dev.remoteLock.isLocked
                            ? 'text-red-700 font-medium'
                            : dev.paired
                              ? 'text-emerald-700 font-medium'
                              : 'text-slate-500'
                        }
                      >
                        {dev.remoteLock.isLocked
                          ? 'Zárolva'
                          : dev.paired
                            ? 'Összekapcsolva'
                            : 'Nincs párosítva'}
                      </span>
                    </div>
                  </div>
                </div>

                {devices.length > 1 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={(e) => handleDelete(e, dev.id)}
                    aria-label={`${dev.deviceName} törlése`}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showAddForm ? 'Mégsem' : 'Új gyerek telefon'}
        </button>
      </div>

      {error && (
        <div role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2">
          {error}
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={handleAdd}
          className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-5 gap-4 items-end"
        >
          <div>
            <label htmlFor="add-child-name" className="block text-xs font-medium text-slate-600 mb-1">
              Gyerek neve
            </label>
            <input
              id="add-child-name"
              type="text"
              required
              value={childName}
              onChange={(e) => setChildName(e.target.value)}
              placeholder="Pl. Máté"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label htmlFor="add-dev-name" className="block text-xs font-medium text-slate-600 mb-1">
              Telefon neve
            </label>
            <input
              id="add-dev-name"
              type="text"
              required
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              placeholder="Pl. Máté Telefonja"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label htmlFor="add-dev-model" className="block text-xs font-medium text-slate-600 mb-1">
              Típus (opcionális)
            </label>
            <input
              id="add-dev-model"
              type="text"
              value={deviceModel}
              onChange={(e) => setDeviceModel(e.target.value)}
              placeholder="Pl. Honor 90 Lite"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label htmlFor="add-dev-limit" className="block text-xs font-medium text-slate-600 mb-1">
              Napi limit (perc)
            </label>
            <input
              id="add-dev-limit"
              type="number"
              min={15}
              max={720}
              value={dailyLimit}
              onChange={(e) => setDailyLimit(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
            >
              Hozzáadás és kód kérése
            </button>
          </div>
        </form>
      )}
    </section>
  );
};
