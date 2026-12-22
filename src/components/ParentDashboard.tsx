import React, { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Clock,
  Download,
  KeyRound,
  LayoutGrid,
  LifeBuoy,
  Lock,
  Menu,
  RefreshCw,
  Shield,
  Smartphone,
  Unlock,
  X,
} from 'lucide-react';
import type { AuthStatusResponse, FamilyPolicySnapshot } from '../types/parental';
import {
  clearRemoteLockApi,
  connectPolicySocket,
  fetchAuthStatus,
  fetchFamilyState,
  setUnauthorizedHandler,
  triggerRemoteLockApi,
} from '../lib/api';
import { PinAuthGate } from './PinAuthGate';
import { ChildSwitcherBar } from './ChildSwitcherBar';
import { OverviewLockPanel } from './OverviewLockPanel';
import { AppFilterPanel } from './AppFilterPanel';
import { ScheduleLimitsPanel } from './ScheduleLimitsPanel';
import { ChildDeviceView } from './ChildDeviceView';
import { AndroidApkExportPanel } from './AndroidApkExportPanel';
import { PinSecurityPanel } from './PinSecurityPanel';
import { BugReportPanel } from './BugReportPanel';
import { PWAInstallButton } from './PWAInstallButton';

type NavTab = 'overview' | 'apps' | 'schedule' | 'apk' | 'security' | 'bug' | 'child';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Áttekintés', icon: Shield },
  { id: 'apps', label: 'Alkalmazások', icon: LayoutGrid },
  { id: 'schedule', label: 'Időkorlátok', icon: Clock },
  { id: 'apk', label: 'Telepítés', icon: Download },
  { id: 'security', label: 'PIN és beállítások', icon: KeyRound },
  { id: 'bug', label: 'Hibabejelentés', icon: LifeBuoy },
];

interface ParentDashboardProps {
  /** A család linkjének vége: /cs/<familySlug> */
  familySlug: string;
}

export const ParentDashboard: React.FC<ParentDashboardProps> = ({ familySlug }) => {
  const tokenStorageKey = `gyerekzar_parent_token:${familySlug}`;

  const [token, setToken] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(tokenStorageKey);
    } catch {
      return null;
    }
  });
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [family, setFamily] = useState<FamilyPolicySnapshot | null>(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('deviceId') || '';
  });
  const [wsConnected, setWsConnected] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [headerBusy, setHeaderBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const persistToken = (next: string | null) => {
    setToken(next);
    try {
      if (next) {
        window.localStorage.setItem(tokenStorageKey, next);
      } else {
        window.localStorage.removeItem(tokenStorageKey);
      }
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    setUnauthorizedHandler(() => {
      persistToken(null);
      setFamily(null);
      setActionError('A szülői munkamenet lejárt. Jelentkezzen be újra a PIN-kóddal.');
    });
    return () => setUnauthorizedHandler(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [familySlug]);

  useEffect(() => {
    let active = true;
    fetchAuthStatus(token, familySlug)
      .then(async (auth) => {
        if (!active) return;
        setAuthStatus(auth);
        setLoadError(null);

        if (!auth.family) {
          setLoadError(
            'Ezen a címen nincs család. Ellenőrizze a linket, vagy regisztráljon új családot.'
          );
          return;
        }
        if (auth.family.disabled) {
          setLoadError('Ez a családi fiók le van tiltva. Kérjük, vegye fel a kapcsolatot velünk.');
          return;
        }

        if (token && !auth.authenticated) {
          persistToken(null);
          setFamily(null);
          return;
        }

        if (token && auth.authenticated) {
          try {
            const snapshot = await fetchFamilyState(token);
            if (!active) return;
            setFamily(snapshot);
            setSelectedDeviceId((prev) =>
              snapshot.devices.some((d) => d.id === prev) ? prev : snapshot.devices[0]?.id || ''
            );
          } catch {
            if (!active) return;
            setActionError('Nem sikerült betölteni a készülékek adatait. Próbálja újra!');
          }
        }
      })
      .catch(() => {
        if (!active) return;
        setLoadError('Nem sikerült elérni a szervert. Ellenőrizze az internetkapcsolatot!');
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, familySlug]);

  useEffect(() => {
    if (!token) {
      setWsConnected(false);
      return;
    }
    const disconnect = connectPolicySocket(
      { token, familySlug },
      (snapshot) => {
        setFamily(snapshot);
        setSelectedDeviceId((prev) =>
          snapshot.devices.some((d) => d.id === prev) ? prev : snapshot.devices[0]?.id || ''
        );
      },
      (connected) => {
        setWsConnected(connected);
      }
    );
    return disconnect;
  }, [token, familySlug]);

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-center">
          <h1 className="text-lg font-bold text-slate-900">GyerekZár</h1>
          <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {loadError}
          </p>
          <a
            href="/"
            className="inline-block px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
          >
            Vissza a kezdőoldalra
          </a>
        </div>
      </div>
    );
  }

  if (!authStatus) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-center">
          <div className="text-sm font-medium text-slate-700">Betöltés...</div>
        </div>
      </div>
    );
  }

  if (!token) {
    return (
      <PinAuthGate
        familySlug={familySlug}
        familyName={authStatus.family?.name || 'Család'}
        pinConfigured={authStatus.pinConfigured}
        usingEnvOverride={authStatus.usingEnvOverride}
        parentProfile={authStatus.parent}
        serverUrl={authStatus.serverUrl}
        apkDownloadUrl={authStatus.apkDownloadUrl}
        onAuthenticated={(issuedToken) => {
          setActionError(null);
          persistToken(issuedToken);
          setAuthStatus((prev) =>
            prev ? { ...prev, pinConfigured: true, authenticated: true } : prev
          );
        }}
      />
    );
  }

  if (!family) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="h-5 w-40 bg-slate-200 rounded animate-pulse" />
          <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
          <div className="h-10 w-full bg-slate-100 rounded animate-pulse" />
          {actionError && (
            <div
              role="alert"
              className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3"
            >
              {actionError}
            </div>
          )}
        </div>
      </div>
    );
  }

  const familyName = family.family?.name || authStatus.family?.name || 'Család';
  const hasDevices = family.devices.length > 0;
  const activeDevice =
    family.devices.find((d) => d.id === selectedDeviceId) || family.devices[0] || null;
  const activeNav =
    NAV_ITEMS.find((item) => item.id === activeTab) ||
    (activeTab === 'child'
      ? { id: 'child' as NavTab, label: 'Előnézet', icon: Shield }
      : NAV_ITEMS[0]);

  const resolvedServerUrl = (authStatus.serverUrl || window.location.origin).replace(/\/+$/, '');
  const latestApkVersionCode = authStatus.latestApkVersionCode ?? 0;
  const latestApkVersionName = authStatus.latestApkVersionName || '0.5';
  const outdatedDevices = family.devices.filter(
    (d) =>
      d.paired &&
      typeof d.appVersionCode === 'number' &&
      latestApkVersionCode > 0 &&
      d.appVersionCode < latestApkVersionCode
  );
  const hasAppUpdate = outdatedDevices.length > 0;

  const handleHeaderLockToggle = async () => {
    if (!activeDevice) return;
    setActionError(null);
    setHeaderBusy(true);
    try {
      const next = activeDevice.remoteLock.isLocked
        ? await clearRemoteLockApi(token, activeDevice.id)
        : await triggerRemoteLockApi(
            token,
            activeDevice.id,
            activeDevice.remoteLock.defaultLockDurationMinutes || 30,
            activeDevice.remoteLock.reason
          );
      setFamily(next);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Nem sikerült a zárolás módosítása.');
    } finally {
      setHeaderBusy(false);
    }
  };

  const handleRefreshDashboard = async () => {
    setActionError(null);
    setHeaderBusy(true);
    try {
      const snapshot = await fetchFamilyState(token);
      setFamily(snapshot);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Nem sikerült a frissítés.');
    } finally {
      setHeaderBusy(false);
    }
  };

  const showDeviceSwitcher =
    activeTab === 'overview' || activeTab === 'apps' || activeTab === 'schedule';

  const sidebarFooter = (
    <div className="p-4 border-t border-slate-100 space-y-3">
      <PWAInstallButton compact />
      <div className="text-xs text-slate-500 space-y-0.5">
        <div className="font-semibold text-slate-700 truncate">{familyName}</div>
        <div className="truncate">{family.parent?.name || 'Szülői fiók'}</div>
        <div className="font-mono text-[11px] text-slate-400 truncate">/cs/{familySlug}</div>
      </div>
    </div>
  );

  const navButtons = (onNavigate?: () => void) =>
    NAV_ITEMS.map((item) => {
      const Icon = item.icon;
      const isActive = item.id === activeTab;
      return (
        <button
          key={item.id}
          type="button"
          onClick={() => {
            setActionError(null);
            setActiveTab(item.id);
            onNavigate?.();
          }}
          className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            isActive
              ? 'bg-blue-50 text-blue-700'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Icon className="w-4 h-4 shrink-0" />
          <span className="truncate flex-1 text-left">{item.label}</span>
          {item.id === 'apk' && hasAppUpdate && (
            <ArrowUpCircle
              className="w-4 h-4 text-amber-600 shrink-0"
              aria-label="Új verzió érhető el"
            />
          )}
        </button>
      );
    });

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 bg-white border-r border-slate-200">
        <div className="h-16 px-6 border-b border-slate-200 flex items-center">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            GyerekZár
          </span>
        </div>
        <nav className="flex-1 p-3 space-y-1">{navButtons()}</nav>
        {sidebarFooter}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[85vw] bg-white h-full border-r border-slate-200 flex flex-col">
            <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-lg font-bold tracking-tight text-slate-900">GyerekZár</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Menü bezárása"
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navButtons(() => setMobileMenuOpen(false))}
            </nav>
            {sidebarFooter}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Menü megnyitása"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="hidden sm:inline text-slate-500">{familyName}</span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">{activeNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasAppUpdate && (
              <button
                type="button"
                onClick={() => setActiveTab('apk')}
                title={`Új verzió érhető el: v${latestApkVersionName}`}
                aria-label={`Új verzió érhető el: v${latestApkVersionName}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowUpCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="hidden sm:inline">Frissítés</span>
              </button>
            )}
            <button
              type="button"
              disabled={headerBusy}
              onClick={handleRefreshDashboard}
              title="Adatok frissítése"
              aria-label="Adatok frissítése"
              className="inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-colors shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${headerBusy ? 'animate-spin' : ''}`} />
            </button>
            {activeDevice && (
              <button
                type="button"
                disabled={headerBusy}
                onClick={handleHeaderLockToggle}
                className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  activeDevice.remoteLock.isLocked
                    ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                    : 'bg-red-600 hover:bg-red-700 text-white'
                }`}
              >
                {activeDevice.remoteLock.isLocked ? (
                  <>
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Feloldás</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    <span>Zárolás</span>
                  </>
                )}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-5xl w-full mx-auto space-y-4">
          {actionError && (
            <div
              role="alert"
              className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800 flex items-center justify-between gap-3"
            >
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="text-red-600 hover:text-red-900 shrink-0"
                aria-label="Bezárás"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {showDeviceSwitcher && (
            <ChildSwitcherBar
              token={token}
              devices={family.devices}
              selectedDeviceId={activeDevice?.id || ''}
              onSelectDevice={setSelectedDeviceId}
              onFamilyChange={(next, selectId) => {
                setFamily(next);
                if (selectId) setSelectedDeviceId(selectId);
              }}
            />
          )}

          {!hasDevices && activeTab !== 'bug' && activeTab !== 'security' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 text-center space-y-3">
              <Smartphone className="w-8 h-8 text-blue-600 mx-auto" />
              <h2 className="text-base font-semibold text-slate-900">
                Vegye fel az első gyerek telefonját
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Kattintson fent az <strong>Új gyerek telefon</strong> gombra. A készülék kap egy
                saját párosító kódot, amit a telefonra telepített GyerekZár appba kell beírni.
              </p>
            </div>
          )}

          {hasDevices && activeDevice && activeTab === 'overview' && (
            <OverviewLockPanel
              token={token}
              device={activeDevice}
              totalDevicesCount={family.devices.length}
              serverUrl={resolvedServerUrl}
              wsConnected={wsConnected}
              onFamilyChange={setFamily}
              onOpenInstallGuide={() => setActiveTab('apk')}
            />
          )}
          {hasDevices && activeDevice && activeTab === 'apps' && (
            <AppFilterPanel token={token} device={activeDevice} onFamilyChange={setFamily} />
          )}
          {hasDevices && activeDevice && activeTab === 'schedule' && (
            <ScheduleLimitsPanel token={token} device={activeDevice} onFamilyChange={setFamily} />
          )}
          {activeTab === 'apk' && (
            <AndroidApkExportPanel
              token={token}
              device={activeDevice || undefined}
              serverUrl={resolvedServerUrl}
              initialApkUrl={authStatus.apkDownloadUrl}
              latestApkVersionName={latestApkVersionName}
              hasAppUpdate={hasAppUpdate}
            />
          )}
          {activeTab === 'security' && (
            <PinSecurityPanel
              token={token}
              onLockSession={() => {
                persistToken(null);
                setFamily(null);
              }}
              onOpenChildPreview={() => setActiveTab('child')}
            />
          )}
          {activeTab === 'bug' && (
            <BugReportPanel
              token={token}
              familyName={familyName}
              familySlug={familySlug}
              appVersionName={latestApkVersionName}
            />
          )}
          {hasDevices && activeDevice && activeTab === 'child' && (
            <ChildDeviceView
              family={family}
              selectedDeviceId={activeDevice.id}
              onSelectDevice={setSelectedDeviceId}
              wsConnected={wsConnected}
              onFamilyChange={setFamily}
              onReturnToParent={() => setActiveTab('overview')}
            />
          )}
        </main>
      </div>
    </div>
  );
};
