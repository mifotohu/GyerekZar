import React, { useEffect, useState } from 'react';
import {
  Clock,
  Download,
  KeyRound,
  LayoutGrid,
  Lock,
  Menu,
  Shield,
  Smartphone,
  Unlock,
  X,
} from 'lucide-react';
import type { AuthStatusResponse, FamilyPolicySnapshot } from './types/parental';
import {
  clearRemoteLockApi,
  connectPolicySocket,
  fetchAuthStatus,
  fetchFamilyState,
  triggerRemoteLockApi,
} from './lib/api';
import { PinAuthGate } from './components/PinAuthGate';
import { ChildSwitcherBar } from './components/ChildSwitcherBar';
import { OverviewLockPanel } from './components/OverviewLockPanel';
import { AppFilterPanel } from './components/AppFilterPanel';
import { ScheduleLimitsPanel } from './components/ScheduleLimitsPanel';
import { ChildDeviceView } from './components/ChildDeviceView';
import { AndroidApkExportPanel } from './components/AndroidApkExportPanel';
import { PinSecurityPanel } from './components/PinSecurityPanel';
import { PWAInstallButton } from './components/PWAInstallButton';

type NavTab = 'overview' | 'apps' | 'schedule' | 'child' | 'apk' | 'security';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Kezdőlap & Zárolás', icon: Shield },
  { id: 'apps', label: 'Alkalmazások tiltása', icon: LayoutGrid },
  { id: 'schedule', label: 'Napi időkorlát & Esti zár', icon: Clock },
  { id: 'child', label: 'Gyerek telefon teszt', icon: Smartphone },
  { id: 'apk', label: 'Telepítés a telefonra', icon: Download },
  { id: 'security', label: 'Szülői PIN-kód', icon: KeyRound },
];

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [family, setFamily] = useState<FamilyPolicySnapshot | null>(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('deviceId') || '';
  });
  const [wsConnected, setWsConnected] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [standaloneChild, setStandaloneChild] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'child';
  });
  const [headerBusy, setHeaderBusy] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([fetchAuthStatus(token), fetchFamilyState()])
      .then(([auth, snapshot]) => {
        if (!active) return;
        setAuthStatus(auth);
        setFamily(snapshot);
        setSelectedDeviceId((prev) =>
          snapshot.devices.some((d) => d.id === prev) ? prev : snapshot.devices[0]?.id || ''
        );
      })
      .catch(() => {
        // Retry handled via WebSocket or interaction
      });
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    const disconnect = connectPolicySocket(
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
  }, []);

  if (!authStatus || !family) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="h-5 w-40 bg-slate-200 rounded animate-pulse" />
          <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
          <div className="h-10 w-full bg-slate-100 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  const activeDevice =
    family.devices.find((d) => d.id === selectedDeviceId) || family.devices[0];

  if (standaloneChild) {
    return (
      <ChildDeviceView
        family={family}
        selectedDeviceId={activeDevice.id}
        onSelectDevice={setSelectedDeviceId}
        wsConnected={wsConnected}
        onFamilyChange={setFamily}
        standalone
        onReturnToParent={() => {
          setStandaloneChild(false);
          const url = new URL(window.location.href);
          url.searchParams.delete('mode');
          url.searchParams.delete('deviceId');
          window.history.replaceState({}, '', url.toString());
        }}
      />
    );
  }

  if (!token) {
    return (
      <PinAuthGate
        pinConfigured={authStatus.pinConfigured}
        usingEnvOverride={authStatus.usingEnvOverride}
        parentProfile={authStatus.parent}
        sampleDevice={activeDevice}
        onAuthenticated={(issuedToken) => {
          setToken(issuedToken);
          setAuthStatus((prev) =>
            prev ? { ...prev, pinConfigured: true, authenticated: true } : prev
          );
        }}
        onOpenChildMode={() => setStandaloneChild(true)}
      />
    );
  }

  const activeNav = NAV_ITEMS.find((item) => item.id === activeTab) || NAV_ITEMS[0];

  const handleHeaderLockToggle = async () => {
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
    } finally {
      setHeaderBusy(false);
    }
  };

  const showDeviceSwitcher =
    activeTab === 'overview' || activeTab === 'apps' || activeTab === 'schedule';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200">
        <div className="h-16 px-6 border-b border-slate-200 flex items-center">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            GyerekZár
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <div className="font-medium text-slate-700 truncate">
            {family.parent?.name || 'Szülői fiók'}
          </div>
          <div>
            {family.devices.length} gyerek telefon ·{' '}
            {wsConnected ? 'Élő kapcsolat' : 'Kapcsolódás...'}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full border-r border-slate-200 flex flex-col">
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
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = item.id === activeTab;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 space-y-3">
              <PWAInstallButton compact />
              <div className="text-xs text-slate-500">
                <div className="font-medium text-slate-700 truncate">
                  {family.parent?.name || 'Szülői fiók'}
                </div>
                <div>
                  {family.devices.length} gyerek telefon ·{' '}
                  {wsConnected ? 'Élő kapcsolat' : 'Kapcsolódás...'}
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Navigáció megnyitása"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm truncate">
              <span className="hidden sm:inline text-slate-500">GyerekZár</span>
              <span className="hidden sm:inline text-slate-400" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">{activeNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:block">
              <PWAInstallButton compact />
            </div>
            <button
              type="button"
              disabled={headerBusy}
              onClick={handleHeaderLockToggle}
              className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeDevice.remoteLock.isLocked
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-red-600 hover:bg-red-700 text-white'
              }`}
            >
              {activeDevice.remoteLock.isLocked ? (
                <>
                  <Unlock className="w-3.5 h-3.5" />
                  <span className="max-w-[110px] sm:max-w-none truncate">
                    {activeDevice.childName} feloldása
                  </span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span className="max-w-[110px] sm:max-w-none truncate">
                    {activeDevice.childName} zárolása
                  </span>
                </>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-6xl w-full mx-auto">
          {showDeviceSwitcher && (
            <ChildSwitcherBar
              token={token}
              devices={family.devices}
              selectedDeviceId={activeDevice.id}
              onSelectDevice={setSelectedDeviceId}
              onFamilyChange={(next, selectId) => {
                setFamily(next);
                if (selectId) setSelectedDeviceId(selectId);
              }}
            />
          )}

          {activeTab === 'overview' && (
            <OverviewLockPanel
              token={token}
              device={activeDevice}
              totalDevicesCount={family.devices.length}
              wsConnected={wsConnected}
              onFamilyChange={setFamily}
              onOpenInstallGuide={() => setActiveTab('apk')}
            />
          )}
          {activeTab === 'apps' && (
            <AppFilterPanel
              token={token}
              device={activeDevice}
              onFamilyChange={setFamily}
            />
          )}
          {activeTab === 'schedule' && (
            <ScheduleLimitsPanel
              token={token}
              device={activeDevice}
              onFamilyChange={setFamily}
            />
          )}
          {activeTab === 'child' && (
            <ChildDeviceView
              family={family}
              selectedDeviceId={activeDevice.id}
              onSelectDevice={setSelectedDeviceId}
              wsConnected={wsConnected}
              onFamilyChange={setFamily}
            />
          )}
          {activeTab === 'apk' && (
            <AndroidApkExportPanel
              device={activeDevice}
              onOpenChildMode={() => setActiveTab('child')}
            />
          )}
          {activeTab === 'security' && (
            <PinSecurityPanel
              token={token}
              onLockSession={() => setToken(null)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
