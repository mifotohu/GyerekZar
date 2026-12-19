import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  AppCategory,
  AppFilterStatus,
  ChildDevice,
  FamilyPolicySnapshot,
} from '../types/parental';
import { addAppRuleApi, deleteAppRuleApi, updateAppRuleApi } from '../lib/api';
import { generateDailyUsageReportText } from '../lib/usageReportText';

interface AppFilterPanelProps {
  token: string;
  device: ChildDevice;
  onFamilyChange: (next: FamilyPolicySnapshot) => void;
}

const CATEGORIES: AppCategory[] = [
  'Közösségi',
  'Kommunikáció',
  'Videó',
  'Zene',
  'Játék',
  'Tanulás',
  'Böngésző',
  'Egyéb',
];

export const AppFilterPanel: React.FC<AppFilterPanelProps> = ({
  token,
  device,
  onFamilyChange,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AppFilterStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showAddCustom, setShowAddCustom] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPackage, setNewPackage] = useState('');
  const [newCategory, setNewCategory] = useState<AppCategory>('Játék');
  const [newStatus, setNewStatus] = useState<AppFilterStatus>('blocked');
  const [newLimit, setNewLimit] = useState('30');
  const [adding, setAdding] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);

  const usageReportText = useMemo(() => generateDailyUsageReportText(device), [device]);

  const handleCopyUsage = async () => {
    try {
      await navigator.clipboard.writeText(usageReportText);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = usageReportText;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedReport(true);
    window.setTimeout(() => setCopiedReport(false), 2000);
  };

  const handleDownloadUsageTxt = () => {
    const blob = new Blob([usageReportText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    const safeChild = device.childName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'gyerek';
    a.href = url;
    a.download = `gyerekzar-napi-hasznalat-${safeChild}-${dateStamp}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const extractPackageId = (raw: string): string => {
    const trimmed = raw.trim();
    const match = trimmed.match(/[?&]id=([a-zA-Z0-9._]+)/);
    if (match && match[1]) {
      return match[1].toLowerCase();
    }
    return trimmed;
  };

  const filteredApps = device.apps.filter((app) => {
    const matchesStatus = statusFilter === 'all' || app.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      q.length === 0 ||
      app.appName.toLowerCase().includes(q) ||
      app.category.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const handleStatusChange = async (appId: string, status: AppFilterStatus) => {
    setError(null);
    setBusyId(appId);
    try {
      const current = device.apps.find((a) => a.id === appId);
      const updated = await updateAppRuleApi(token, device.id, appId, {
        status,
        dailyLimitMinutes:
          status === 'limited' && (!current || current.dailyLimitMinutes === 0)
            ? 30
            : current?.dailyLimitMinutes,
      });
      onFamilyChange(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nem sikerült a módosítás mentése.');
    } finally {
      setBusyId(null);
    }
  };

  const handleLimitChange = async (appId: string, minutes: number) => {
    setError(null);
    setBusyId(appId);
    try {
      const updated = await updateAppRuleApi(token, device.id, appId, {
        dailyLimitMinutes: minutes,
      });
      onFamilyChange(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nem sikerült a napi időkorlát mentése.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (appId: string) => {
    setError(null);
    setBusyId(appId);
    try {
      const updated = await deleteAppRuleApi(token, device.id, appId);
      onFamilyChange(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nem sikerült az alkalmazás eltávolítása.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddApp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setAdding(true);
    try {
      const updated = await addAppRuleApi(token, device.id, {
        appName: newName,
        packageName: newPackage,
        category: newCategory,
        status: newStatus,
        dailyLimitMinutes: Number(newLimit) || 30,
      });
      onFamilyChange(updated);
      setNewName('');
      setNewPackage('');
      setShowAddCustom(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hiba az alkalmazás hozzáadásakor.');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Alkalmazások engedélyezése és tiltása — {device.childName}
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Egy kattintással eldöntheti, hogy melyik alkalmazást használhatja a gyermeke, vagy
              hány percig engedélyezi naponta.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
            <div className="relative w-full sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Alkalmazás keresése..."
                className="pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'all', label: 'Összes' },
                  { id: 'allowed', label: 'Engedélyezve' },
                  { id: 'limited', label: 'Napi limit' },
                  { id: 'blocked', label: 'Tiltva' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`flex-1 sm:flex-none px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mx-6 mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5"
          >
            {error}
          </div>
        )}

        {/* Mobile Card View (< md) */}
        <div className="md:hidden divide-y divide-slate-100">
          {filteredApps.length === 0 ? (
            <div className="py-10 px-4 text-center text-sm text-slate-500">
              Nincs a keresésnek megfelelő alkalmazás.
            </div>
          ) : (
            filteredApps.map((app) => (
              <div key={app.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {app.appName}
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                      <span>{app.category}</span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">
                        {app.status === 'limited'
                          ? `${app.usedMinutesToday} / ${app.dailyLimitMinutes} perc`
                          : `${app.usedMinutesToday} perc ma`}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === app.id}
                    onClick={() => handleDelete(app.id)}
                    aria-label={`${app.appName} eltávolítása`}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {app.status === 'limited' && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-600">Napi limit:</span>
                    <input
                      key={`${app.id}-mobile-${app.dailyLimitMinutes}`}
                      type="number"
                      min={1}
                      max={480}
                      step={1}
                      disabled={busyId === app.id}
                      defaultValue={app.dailyLimitMinutes || 30}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.currentTarget.blur();
                        }
                      }}
                      onBlur={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val) && val >= 1 && val !== app.dailyLimitMinutes) {
                          handleLimitChange(app.id, val);
                        }
                      }}
                      className="w-20 px-2.5 py-1 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <span className="text-xs text-slate-500">perc</span>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    disabled={busyId === app.id}
                    onClick={() => handleStatusChange(app.id, 'allowed')}
                    className={`py-2 text-xs font-medium rounded-md transition-colors ${
                      app.status === 'allowed'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Engedélyezve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === app.id}
                    onClick={() => handleStatusChange(app.id, 'limited')}
                    className={`py-2 text-xs font-medium rounded-md transition-colors ${
                      app.status === 'limited'
                        ? 'bg-amber-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Napi limit
                  </button>
                  <button
                    type="button"
                    disabled={busyId === app.id}
                    onClick={() => handleStatusChange(app.id, 'blocked')}
                    className={`py-2 text-xs font-medium rounded-md transition-colors ${
                      app.status === 'blocked'
                        ? 'bg-red-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Tiltva
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table View (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-6">Alkalmazás</th>
                <th className="py-3 px-4">Típus</th>
                <th className="py-3 px-4 text-right">Mai használat</th>
                <th className="py-3 px-4">Napi időkorlát</th>
                <th className="py-3 px-4">Engedély vagy tiltás</th>
                <th className="py-3 px-6 text-right">Eltávolítás</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredApps.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 px-6 text-center text-slate-500">
                    Nincs a keresésnek megfelelő alkalmazás.
                  </td>
                </tr>
              ) : (
                filteredApps.map((app) => (
                  <tr key={app.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6 font-medium text-slate-900">{app.appName}</td>
                    <td className="py-3 px-4 text-slate-600">{app.category}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                      {app.status === 'limited'
                        ? `${app.usedMinutesToday} / ${app.dailyLimitMinutes} perc`
                        : `${app.usedMinutesToday} perc`}
                    </td>
                    <td className="py-3 px-4">
                      {app.status === 'limited' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            key={`${app.id}-desktop-${app.dailyLimitMinutes}`}
                            type="number"
                            min={1}
                            max={480}
                            step={1}
                            disabled={busyId === app.id}
                            defaultValue={app.dailyLimitMinutes || 30}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.currentTarget.blur();
                              }
                            }}
                            onBlur={(e) => {
                              const val = Number(e.target.value);
                              if (Number.isFinite(val) && val >= 1 && val !== app.dailyLimitMinutes) {
                                handleLimitChange(app.id, val);
                              }
                            }}
                            className="w-20 px-2.5 py-1 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                          <span className="text-xs text-slate-500">perc</span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                        <button
                          type="button"
                          disabled={busyId === app.id}
                          onClick={() => handleStatusChange(app.id, 'allowed')}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                            app.status === 'allowed'
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Engedélyezve
                        </button>
                        <button
                          type="button"
                          disabled={busyId === app.id}
                          onClick={() => handleStatusChange(app.id, 'limited')}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                            app.status === 'limited'
                              ? 'bg-amber-600 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Napi limit
                        </button>
                        <button
                          type="button"
                          disabled={busyId === app.id}
                          onClick={() => handleStatusChange(app.id, 'blocked')}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                            app.status === 'blocked'
                              ? 'bg-red-600 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Tiltva
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-6 text-right">
                      <button
                        type="button"
                        disabled={busyId === app.id}
                        onClick={() => handleDelete(app.id)}
                        aria-label={`${app.appName} eltávolítása`}
                        className="p-2 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Daily Usage Export (.txt / Copy) */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-slate-900">
            Napi használat letöltése vagy másolása
          </h3>
          <p className="text-xs text-slate-500">
            {device.childName} mai képernyőideje és alkalmazásonkénti listája egyszerű szövegként
            (.txt).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyUsage}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-medium rounded-lg transition-colors whitespace-nowrap"
          >
            {copiedReport ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
            {copiedReport ? 'Kimásolva' : 'Lista másolása'}
          </button>
          <button
            type="button"
            onClick={handleDownloadUsageTxt}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Letöltés (.txt)
          </button>
        </div>
      </section>

      {/* Collapsible Add Extra App */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAddCustom((prev) => !prev)}
          className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
        >
          <div>
            <div className="text-sm font-semibold text-slate-900">
              Hiányzik egy alkalmazás a listából?
            </div>
            <div className="text-xs text-slate-500">
              Itt tud további játékot vagy programot felvenni {device.childName} telefonjához.
            </div>
          </div>
          {showAddCustom ? (
            <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
          )}
        </button>

        {showAddCustom && (
          <div className="px-6 pb-6 pt-4 border-t border-slate-200 space-y-5">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs text-slate-700 leading-relaxed">
              <div className="font-semibold text-slate-900">
                Hogyan adhat hozzá új alkalmazást? (4 egyszerű lépés)
              </div>
              <ol className="list-decimal list-inside space-y-1">
                <li>
                  Nyissa meg a <strong>Google Play Áruházat</strong> (vagy böngészőben a{' '}
                  <span className="font-mono">play.google.com</span> oldalt), és keresse meg az
                  alkalmazást.
                </li>
                <li>
                  Koppintson a <strong>Megosztás → Link másolása</strong> gombra.
                </li>
                <li>
                  Illessze be a kimásolt linket a <strong>Telefonos azonosító</strong> mezőbe — a
                  rendszer automatikusan kiszedi belőle az azonosítót (pl.{' '}
                  <span className="font-mono">com.supercell.clashroyale</span>).
                </li>
                <li>
                  Adja meg az alkalmazás nevét, válassza ki a tiltást vagy napi limitet, és
                  kattintson a <strong>Hozzáadás</strong> gombra.
                </li>
              </ol>
            </div>

            <form
              onSubmit={handleAddApp}
              className="grid grid-cols-1 md:grid-cols-6 gap-4 items-end"
            >
              <div className="md:col-span-1">
                <label htmlFor="new-app-name" className="block text-xs font-medium text-slate-600 mb-1">
                  Alkalmazás neve
                </label>
                <input
                  id="new-app-name"
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Pl. Clash Royale"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="new-app-pkg" className="block text-xs font-medium text-slate-600 mb-1">
                  Telefonos azonosító (vagy Play Áruház link)
                </label>
                <input
                  id="new-app-pkg"
                  type="text"
                  required
                  value={newPackage}
                  onChange={(e) => setNewPackage(extractPackageId(e.target.value))}
                  placeholder="pl. com.example.jatek vagy Play link"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            <div>
              <label htmlFor="new-app-cat" className="block text-xs font-medium text-slate-600 mb-1">
                Típus
              </label>
              <select
                id="new-app-cat"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as AppCategory)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="new-app-status" className="block text-xs font-medium text-slate-600 mb-1">
                Beállítás
              </label>
              <div className="flex gap-2">
                <select
                  id="new-app-status"
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as AppFilterStatus)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="blocked">Tiltva</option>
                  <option value="limited">Napi limit</option>
                  <option value="allowed">Engedélyezve</option>
                </select>
                {newStatus === 'limited' && (
                  <input
                    type="number"
                    min={5}
                    max={480}
                    value={newLimit}
                    onChange={(e) => setNewLimit(e.target.value)}
                    className="w-16 px-2 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                )}
              </div>
            </div>
            <div>
              <button
                type="submit"
                disabled={adding}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Hozzáadás
              </button>
            </div>
          </form>
          </div>
        )}
      </section>
    </div>
  );
};
