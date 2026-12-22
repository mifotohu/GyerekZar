import React, { useState } from 'react';
import { Delete } from 'lucide-react';
import type { ParentProfile } from '../types/parental';
import { loginWithPinApi, setupInitialPinApi } from '../lib/api';
import { AndroidApkExportPanel } from './AndroidApkExportPanel';

interface PinAuthGateProps {
  /** Melyik család oldalán vagyunk (a /cs/<slug> link vége). */
  familySlug: string;
  familyName: string;
  pinConfigured: boolean;
  usingEnvOverride: boolean;
  parentProfile: ParentProfile | null;
  serverUrl?: string;
  apkDownloadUrl?: string | null;
  onAuthenticated: (token: string) => void;
}

export const PinAuthGate: React.FC<PinAuthGateProps> = ({
  familySlug,
  familyName,
  pinConfigured,
  usingEnvOverride,
  parentProfile,
  serverUrl,
  apkDownloadUrl = null,
  onAuthenticated,
}) => {
  const [publicView, setPublicView] = useState<'auth' | 'install'>('auth');
  const [authMode, setAuthMode] = useState<'register' | 'login'>(
    pinConfigured ? 'login' : 'register'
  );

  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleDigit = (digit: string) => {
    setError(null);
    if (pin.length < 8) {
      setPin((prev) => prev + digit);
    }
  };

  const handleBackspace = () => {
    setError(null);
    setPin((prev) => prev.slice(0, -1));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!/^\d{4,8}$/.test(pin)) {
      setError('A PIN-kódnak 4–8 számjegyből kell állnia.');
      return;
    }

    if (authMode === 'register') {
      if (name.trim().length < 2) {
        setError('Kérjük, adja meg a nevét.');
        return;
      }
      if (pin !== confirmPin) {
        setError('A két PIN-kód nem egyezik meg.');
        return;
      }
    }

    setLoading(true);
    try {
      const result =
        authMode === 'login'
          ? await loginWithPinApi(familySlug, pin)
          : await setupInitialPinApi({ family: familySlug, pin, name });
      onAuthenticated(result.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hibás PIN-kód vagy hálózati hiba.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Clean 3-zone Top Bar */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center">
        <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setPublicView('auth')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            GyerekZár
          </button>

          <nav className="flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setPublicView('auth')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                publicView === 'auth' ? 'text-blue-700 font-semibold' : ''
              }`}
            >
              Belépés
            </button>
            <button
              type="button"
              onClick={() => setPublicView('install')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                publicView === 'install' ? 'text-blue-700 font-semibold' : ''
              }`}
            >
              Telepítés
            </button>
          </nav>

          <div className="hidden sm:block shrink-0">
            {apkDownloadUrl ? (
              <a
                href={apkDownloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                APK letöltése
              </a>
            ) : (
              <button
                type="button"
                onClick={() => setPublicView('install')}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Útmutató
              </button>
            )}
          </div>
        </div>
      </header>

      {publicView === 'install' ? (
        <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8">
          <AndroidApkExportPanel
            serverUrl={serverUrl}
            initialApkUrl={apkDownloadUrl}
            isPublicPreview
            onOpenAuth={() => setPublicView('auth')}
          />
        </main>
      ) : (
        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-sm w-full bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="space-y-1 text-center">
              <div className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                {familyName}
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {authMode === 'login' ? 'Szülői belépés' : 'Első beállítás'}
              </h1>
              <p className="text-sm text-slate-600">
                {authMode === 'login'
                  ? parentProfile
                    ? `Üdvözöljük, ${parentProfile.name}!`
                    : 'Adja meg a szülői PIN-kódot.'
                  : 'Válasszon egy 4–8 számjegyű PIN-kódot a szülői vezérlő védelméhez.'}
              </p>
            </div>

            {!pinConfigured && usingEnvOverride && (
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setAuthMode('register');
                  }}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    authMode === 'register'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Új fiók
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setAuthMode('login');
                  }}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    authMode === 'login'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Belépés PIN-nel
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {authMode === 'register' && (
                <div>
                  <label htmlFor="parent-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Az Ön neve
                  </label>
                  <input
                    id="parent-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => {
                      setError(null);
                      setName(e.target.value);
                    }}
                    placeholder="Pl. Péter"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              )}

              <div>
                <label htmlFor="parent-pin" className="block text-xs font-medium text-slate-700 mb-1">
                  {authMode === 'login' ? 'Szülői PIN-kód' : 'PIN-kód (4–8 számjegy)'}
                </label>
                <input
                  id="parent-pin"
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={8}
                  value={pin}
                  onChange={(e) => {
                    setError(null);
                    setPin(e.target.value.replace(/\D/g, ''));
                  }}
                  placeholder="••••"
                  className="w-full px-4 py-2.5 text-center text-xl tracking-[0.4em] font-mono tabular-nums bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {authMode === 'register' && (
                <div>
                  <label htmlFor="confirm-pin" className="block text-xs font-medium text-slate-700 mb-1">
                    PIN-kód újra
                  </label>
                  <input
                    id="confirm-pin"
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={8}
                    value={confirmPin}
                    onChange={(e) => {
                      setError(null);
                      setConfirmPin(e.target.value.replace(/\D/g, ''));
                    }}
                    placeholder="••••"
                    className="w-full px-4 py-2.5 text-center text-xl tracking-[0.4em] font-mono tabular-nums bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              )}

              {authMode === 'login' && (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                    <button
                      key={digit}
                      type="button"
                      onClick={() => handleDigit(digit)}
                      className="h-11 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-base font-medium font-mono tabular-nums text-slate-800 transition-colors"
                    >
                      {digit}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setPin('');
                    }}
                    className="h-11 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 transition-colors"
                  >
                    Törlés
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDigit('0')}
                    className="h-11 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-base font-medium font-mono tabular-nums text-slate-800 transition-colors"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={handleBackspace}
                    aria-label="Utolsó számjegy törlése"
                    className="h-11 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700 transition-colors"
                  >
                    <Delete className="w-4 h-4" />
                  </button>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                {loading
                  ? 'Ellenőrzés...'
                  : authMode === 'login'
                    ? 'Belépés'
                    : 'PIN mentése és belépés'}
              </button>
            </form>

            <div className="pt-3 border-t border-slate-100 text-center">
              <button
                type="button"
                onClick={() => setPublicView('install')}
                className="text-xs font-medium text-blue-700 hover:underline"
              >
                Telepítés és APK letöltése →
              </button>
            </div>
          </div>
        </main>
      )}

      <footer className="py-4 px-6 text-center text-xs text-slate-400">
        GyerekZár · Egyszerű szülői felügyelet
      </footer>
    </div>
  );
};
