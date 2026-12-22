import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  ExternalLink,
  LifeBuoy,
  LogOut,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';
import type { AdminFamilyRow, BugReportRecord, BugReportSummary } from '../types/parental';
import {
  adminLoginApi,
  deleteAdminBugReportApi,
  deleteAdminFamilyApi,
  fetchAdminBugReportApi,
  fetchAdminBugReportsApi,
  fetchAdminFamiliesApi,
  setAdminFamilyDisabledApi,
} from '../lib/api';

const ADMIN_TOKEN_KEY = 'gyerekzar_admin_token';

function formatDateTime(value: number | null | undefined): string {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString('hu-HU', { dateStyle: 'short', timeStyle: 'short' });
  } catch {
    return '—';
  }
}

export const AdminPage: React.FC = () => {
  const [token, setToken] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(ADMIN_TOKEN_KEY);
    } catch {
      return null;
    }
  });
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [families, setFamilies] = useState<AdminFamilyRow[]>([]);
  const [serverUrl, setServerUrl] = useState('');
  const [storage, setStorage] = useState('');
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [bugRecipient, setBugRecipient] = useState('');
  const [reports, setReports] = useState<BugReportSummary[]>([]);
  const [openReport, setOpenReport] = useState<BugReportRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'families' | 'reports'>('families');

  const persistToken = (next: string | null) => {
    setToken(next);
    try {
      if (next) window.localStorage.setItem(ADMIN_TOKEN_KEY, next);
      else window.localStorage.removeItem(ADMIN_TOKEN_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const reload = useCallback(
    async (activeToken: string) => {
      setError(null);
      try {
        const [fam, rep] = await Promise.all([
          fetchAdminFamiliesApi(activeToken),
          fetchAdminBugReportsApi(activeToken),
        ]);
        setFamilies(fam.families);
        setServerUrl(fam.serverUrl);
        setStorage(fam.storage);
        setEmailConfigured(fam.emailConfigured);
        setBugRecipient(fam.bugReportRecipient);
        setReports(rep.reports);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Nem sikerült a betöltés.';
        setError(message);
        if (message.includes('Admin bejelentkezés')) persistToken(null);
      }
    },
    []
  );

  useEffect(() => {
    if (token) void reload(token);
  }, [token, reload]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setBusy(true);
    try {
      const res = await adminLoginApi(password);
      setPassword('');
      persistToken(res.token);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Hibás jelszó.');
    } finally {
      setBusy(false);
    }
  };

  if (!token) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-6">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm bg-white rounded-xl p-6 sm:p-8 space-y-5"
        >
          <div className="text-center space-y-1">
            <h1 className="text-xl font-bold text-slate-900">GyerekZár – admin</h1>
            <p className="text-sm text-slate-600">Csak a regisztrációk kezeléséhez.</p>
          </div>
          <div>
            <label htmlFor="admin-password" className="block text-xs font-medium text-slate-700 mb-1">
              Admin jelszó
            </label>
            <input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setLoginError(null);
                setPassword(e.target.value);
              }}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          {loginError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg"
            >
              {loginError}
            </div>
          )}
          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
          >
            {busy ? 'Ellenőrzés...' : 'Belépés'}
          </button>
        </form>
      </div>
    );
  }

  const handleToggleDisabled = async (row: AdminFamilyRow) => {
    setBusy(true);
    setError(null);
    try {
      const res = await setAdminFamilyDisabledApi(token, row.slug, !row.disabled);
      setFamilies(res.families);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'A módosítás nem sikerült.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (row: AdminFamilyRow) => {
    const confirmed = window.confirm(
      `Biztosan törli a(z) "${row.name}" családot?\n\nEz végleges: a készülékek, szabályok és naplók is törlődnek.`
    );
    if (!confirmed) return;
    setBusy(true);
    setError(null);
    try {
      const res = await deleteAdminFamilyApi(token, row.slug);
      setFamilies(res.families);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'A törlés nem sikerült.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenReport = async (id: string) => {
    setError(null);
    try {
      setOpenReport(await fetchAdminBugReportApi(token, id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'A bejelentés betöltése nem sikerült.');
    }
  };

  const handleDeleteReport = async (id: string) => {
    if (!window.confirm('Biztosan törli ezt a hibabejelentést?')) return;
    setBusy(true);
    try {
      const res = await deleteAdminBugReportApi(token, id);
      setReports(res.reports);
      if (openReport?.id === id) setOpenReport(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'A törlés nem sikerült.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="bg-slate-900 text-white px-4 sm:px-6 h-16 flex items-center">
        <div className="max-w-6xl w-full mx-auto flex items-center justify-between gap-4">
          <span className="text-base font-bold">GyerekZár – admin</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void reload(token)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/20"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Frissítés
            </button>
            <button
              type="button"
              onClick={() => persistToken(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/20"
            >
              <LogOut className="w-3.5 h-3.5" /> Kilépés
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {error && (
          <div
            role="alert"
            className="px-3.5 py-2.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg"
          >
            {error}
          </div>
        )}

        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg w-full sm:w-auto sm:inline-flex">
          <button
            type="button"
            onClick={() => setTab('families')}
            className={`flex-1 sm:flex-none px-4 py-1.5 text-xs font-semibold rounded-md inline-flex items-center justify-center gap-1.5 ${
              tab === 'families' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" /> Családok ({families.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`flex-1 sm:flex-none px-4 py-1.5 text-xs font-semibold rounded-md inline-flex items-center justify-center gap-1.5 ${
              tab === 'reports' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LifeBuoy className="w-3.5 h-3.5" /> Hibabejelentések ({reports.length})
          </button>
        </div>

        {tab === 'families' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500 uppercase tracking-wide">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-semibold">Család</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Link</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Regisztrált</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Készülék</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Utolsó jelzés</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Műveletek</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {families.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                        Még nincs regisztrált család.
                      </td>
                    </tr>
                  )}
                  {families.map((row) => (
                    <tr key={row.slug} className={row.disabled ? 'bg-red-50/50' : undefined}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{row.name}</div>
                        <div className="text-xs text-slate-500">
                          {row.parentName}
                          {row.email ? ` · ${row.email}` : ''}
                        </div>
                        {row.disabled && (
                          <span className="inline-block mt-1 text-[11px] font-semibold text-red-700">
                            LETILTVA
                          </span>
                        )}
                        {row.legacy && (
                          <span className="inline-block mt-1 ml-2 text-[11px] font-semibold text-blue-700">
                            eredeti család
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <a
                          href={`/cs/${row.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono text-xs text-blue-700 hover:underline inline-flex items-center gap-1"
                        >
                          /cs/{row.slug}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {formatDateTime(row.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{row.deviceCount}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {formatDateTime(row.lastHeartbeatAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggleDisabled(row)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
                          >
                            {row.disabled ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Engedélyez
                              </>
                            ) : (
                              <>
                                <Ban className="w-3.5 h-3.5 text-amber-600" /> Letilt
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDelete(row)}
                            aria-label={`${row.name} törlése`}
                            className="inline-flex items-center justify-center p-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 border-t border-slate-100 text-xs text-slate-500 space-y-0.5">
              <div>Szerver: {serverUrl}</div>
              <div>Tároló: {storage === 'supabase' ? 'Supabase adatbázis' : 'helyi fájlok'}</div>
              <div>
                Hibabejelentés e-mail: {emailConfigured ? `bekapcsolva (${bugRecipient})` : 'nincs beállítva'}
              </div>
            </div>
          </div>
        )}

        {tab === 'reports' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {reports.length === 0 && (
                <div className="px-4 py-6 text-center text-sm text-slate-500">
                  Még nincs hibabejelentés.
                </div>
              )}
              {reports.map((rep) => (
                <div key={rep.id} className="px-4 py-3 flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => void handleOpenReport(rep.id)}
                    className="text-left flex-1 min-w-0"
                  >
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {rep.familyName}
                    </div>
                    <div className="text-xs text-slate-600 line-clamp-2">{rep.summary}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {formatDateTime(rep.createdAt)} · e-mail:{' '}
                      {rep.emailStatus === 'sent'
                        ? 'elküldve'
                        : rep.emailStatus === 'pending'
                          ? 'nincs beállítva'
                          : 'sikertelen'}
                      {rep.hasScreenshot ? ' · képpel' : ''}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteReport(rep.id)}
                    aria-label="Bejelentés törlése"
                    className="p-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              {!openReport && (
                <p className="text-sm text-slate-500">
                  Válasszon egy bejelentést a részletek megtekintéséhez.
                </p>
              )}
              {openReport && (
                <>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {openReport.familyName}{' '}
                      <span className="font-mono text-xs text-slate-500">
                        /cs/{openReport.familySlug}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">
                      {formatDateTime(openReport.createdAt)}
                    </div>
                  </div>
                  <p className="text-sm text-slate-800 whitespace-pre-wrap">{openReport.message}</p>
                  {openReport.screenshot && (
                    <img
                      src={openReport.screenshot}
                      alt="A szülő által csatolt képernyőkép"
                      className="w-full rounded-lg border border-slate-200"
                    />
                  )}
                  <div className="pt-2 border-t border-slate-100">
                    <div className="text-xs font-semibold text-slate-700 mb-1">Diagnosztika</div>
                    <pre className="text-[11px] bg-slate-50 border border-slate-200 rounded-lg p-2.5 overflow-x-auto">
                      {JSON.stringify(openReport.diagnostics, null, 2)}
                    </pre>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
