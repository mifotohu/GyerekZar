import React, { useState } from 'react';
import { Delete, Download, KeyRound, Smartphone, UserPlus } from 'lucide-react';
import type { ChildDevice, ParentProfile } from '../types/parental';
import { loginWithPinApi, setupInitialPinApi } from '../lib/api';
import { AndroidApkExportPanel } from './AndroidApkExportPanel';
import { PWAInstallButton } from './PWAInstallButton';

interface PinAuthGateProps {
  pinConfigured: boolean;
  usingEnvOverride: boolean;
  parentProfile: ParentProfile | null;
  sampleDevice: ChildDevice;
  onAuthenticated: (token: string) => void;
  onOpenChildMode: () => void;
}

export const PinAuthGate: React.FC<PinAuthGateProps> = ({
  pinConfigured,
  usingEnvOverride,
  parentProfile,
  sampleDevice,
  onAuthenticated,
  onOpenChildMode,
}) => {
  const [publicView, setPublicView] = useState<'auth' | 'install'>('auth');
  const [authMode, setAuthMode] = useState<'register' | 'login'>(
    pinConfigured ? 'login' : 'register'
  );

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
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
        setError('Kérjük, adja meg a szülő nevét.');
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
          ? await loginWithPinApi(pin)
          : await setupInitialPinApi({ pin, name, email });
      onAuthenticated(result.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hitelesítési hiba történt.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      {/* Public Top Bar — Responsive on Mobile & Desktop */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 sm:py-4">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-3 md:gap-6">
          <div className="flex items-center justify-between gap-3">
            <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              GyerekZár
            </span>
            <div className="flex items-center gap-2 md:hidden">
              <PWAInstallButton compact />
            </div>
          </div>

          <nav className="flex items-center gap-4 sm:gap-6 text-xs sm:text-sm font-medium text-slate-600 overflow-x-auto pb-1 md:pb-0">
            <button
              type="button"
              onClick={() => setPublicView('auth')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                publicView === 'auth' ? 'text-blue-700 border-b-2 border-blue-700' : ''
              }`}
            >
              {pinConfigured ? 'Szülői belépés' : 'Szülői regisztráció'}
            </button>
            <button
              type="button"
              onClick={() => setPublicView('install')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                publicView === 'install' ? 'text-blue-700 border-b-2 border-blue-700' : ''
              }`}
            >
              Telepítés és letöltés
            </button>
            <button
              type="button"
              onClick={onOpenChildMode}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-0.5"
            >
              Gyerek telefon teszt
            </button>
          </nav>

          <div className="hidden md:flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setPublicView('install')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Telepítés és APK
            </button>
          </div>
        </div>
      </header>

      {publicView === 'install' ? (
        <main className="flex-1 max-w-5xl w-full mx-auto p-4 sm:p-6">
          <AndroidApkExportPanel
            device={sampleDevice}
            isPublicPreview
            onOpenAuth={() => setPublicView('auth')}
            onOpenChildMode={onOpenChildMode}
          />
        </main>
      ) : (
        <main className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-5 sm:p-8">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                {authMode === 'login' ? (
                  <KeyRound className="w-5 h-5" />
                ) : (
                  <UserPlus className="w-5 h-5" />
                )}
              </div>
              <div>
                <h1 className="text-xl font-semibold text-slate-900">
                  {authMode === 'login' ? 'Szülői belépés' : 'Szülői regisztráció'}
                </h1>
                <p className="text-sm text-slate-500">
                  {authMode === 'login'
                    ? parentProfile
                      ? `Üdvözöljük, ${parentProfile.name}! Adja meg a szülői PIN-kódot.`
                      : 'Adja meg a beállított szülői PIN-kódot.'
                    : 'Hozza létre szülői fiókját és válasszon egy 4–8 számjegyű PIN-kódot.'}
                </p>
              </div>
            </div>

            {!pinConfigured && usingEnvOverride && (
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-5">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setAuthMode('register');
                  }}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    authMode === 'register'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Új regisztráció
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setAuthMode('login');
                  }}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    authMode === 'login'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Belépés PIN-nel
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {authMode === 'register' && (
                <>
                  <div>
                    <label htmlFor="parent-name" className="block text-sm font-medium text-slate-700 mb-1">
                      Szülő neve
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
                      placeholder="Pl. Kovács Péter"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <label htmlFor="parent-email" className="block text-sm font-medium text-slate-700 mb-1">
                      E-mail cím (opcionális)
                    </label>
                    <input
                      id="parent-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setError(null);
                        setEmail(e.target.value);
                      }}
                      placeholder="szulo@pelda.hu"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </>
              )}

              <div>
                <label htmlFor="parent-pin" className="block text-sm font-medium text-slate-700 mb-1.5">
                  {authMode === 'login'
                    ? 'Szülői PIN-kód'
                    : 'Választott szülői PIN-kód (4–8 számjegy)'}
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
                  className="w-full px-4 py-2.5 text-center text-xl tracking-[0.4em] font-mono tabular-nums bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>

              {authMode === 'register' && (
                <div>
                  <label htmlFor="confirm-pin" className="block text-sm font-medium text-slate-700 mb-1.5">
                    PIN-kód megerősítése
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
                    className="w-full px-4 py-2.5 text-center text-xl tracking-[0.4em] font-mono tabular-nums bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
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
                    ? 'Belépés a szülői felületre'
                    : 'Regisztráció és belépés'}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => setPublicView('install')}
                className="text-blue-700 font-medium hover:underline"
              >
                Telepítési útmutató és letöltés megnyitása
              </button>
              <button
                type="button"
                onClick={onOpenChildMode}
                className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900"
              >
                <Smartphone className="w-3.5 h-3.5" />
                Gyerek telefon teszt
              </button>
            </div>
          </div>
        </main>
      )}

      <footer className="max-w-6xl w-full mx-auto text-center text-xs text-slate-500 py-4 px-6">
        GyerekZár · Play Áruház nélkül telepíthető szülői felügyelet
      </footer>
    </div>
  );
};
