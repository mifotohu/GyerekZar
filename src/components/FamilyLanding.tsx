import React, { useState } from 'react';
import { ArrowRight, Check, Copy, ShieldCheck, UserPlus } from 'lucide-react';
import { registerFamilyApi } from '../lib/api';
import type { FamilyRegistrationResult } from '../types/parental';

/** A beírt linkből vagy címből kiszedi a család azonosítóját (slug). */
export function extractSlug(raw: string): string {
  const text = String(raw || '').trim();
  if (!text) return '';
  const match = /\/cs\/([a-z0-9-]+)/i.exec(text);
  const candidate = match ? match[1] : text.replace(/^\/+|\/+$/g, '');
  return candidate.toLowerCase().replace(/[^a-z0-9-]/g, '');
}

export const FamilyLanding: React.FC = () => {
  const [familyName, setFamilyName] = useState('');
  const [parentName, setParentName] = useState('');
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [pinAgain, setPinAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<FamilyRegistrationResult | null>(null);
  const [copied, setCopied] = useState(false);

  const [openLink, setOpenLink] = useState('');
  const [openError, setOpenError] = useState<string | null>(null);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (familyName.trim().length < 2) {
      setError('Adja meg a család nevét (pl. Kovácsék).');
      return;
    }
    if (parentName.trim().length < 2) {
      setError('Adja meg a szülő nevét.');
      return;
    }
    if (!/^\d{4,8}$/.test(pin)) {
      setError('A PIN-kódnak 4–8 számjegyből kell állnia.');
      return;
    }
    if (pin !== pinAgain) {
      setError('A két PIN-kód nem egyezik meg.');
      return;
    }
    setBusy(true);
    try {
      const result = await registerFamilyApi({
        familyName: familyName.trim(),
        parentName: parentName.trim(),
        pin,
        email: email.trim() || undefined,
      });
      try {
        window.localStorage.setItem(`gyerekzar_parent_token:${result.slug}`, result.token);
      } catch {
        // Ignore storage errors
      }
      setCreated(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'A regisztráció nem sikerült.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.familyUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handleOpen = (e: React.FormEvent) => {
    e.preventDefault();
    const slug = extractSlug(openLink);
    if (!slug) {
      setOpenError('Illessze be a család saját linkjét (pl. .../cs/kovacsek-k7m2).');
      return;
    }
    window.location.href = `/cs/${slug}`;
  };

  if (created) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
          <div className="text-center space-y-1">
            <ShieldCheck className="w-10 h-10 text-emerald-600 mx-auto" />
            <h1 className="text-xl font-bold text-slate-900">
              Kész! Létrejött a(z) {created.name} fiók
            </h1>
            <p className="text-sm text-slate-600">
              Ez a család saját linkje. <strong>Mentse el</strong> — a belépéshez ez a link és a
              PIN-kód kell.
            </p>
          </div>

          <div className="space-y-2">
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg font-mono text-sm break-all text-slate-900">
              {created.familyUrl}
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg transition-colors"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Vágólapra másolva' : 'Link másolása'}
            </button>
          </div>

          <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 leading-relaxed">
            A linket és a PIN-kódot csak a szülők ismerjék. Aki mindkettőt tudja, hozzáfér a család
            beállításaihoz.
          </div>

          <a
            href={`/cs/${created.slug}`}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-lg transition-colors"
          >
            Tovább a szülői felületre
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center">
        <div className="max-w-4xl w-full mx-auto flex items-center justify-between">
          <span className="text-lg font-bold tracking-tight text-slate-900">GyerekZár</span>
          <span className="text-xs text-slate-500">Egyszerű szülői felügyelet</span>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <UserPlus className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
            <div>
              <h1 className="text-lg font-bold text-slate-900">Új család regisztrálása</h1>
              <p className="text-sm text-slate-600">
                A regisztráció végén kap egy saját linket. A belépéshez a link <em>és</em> a
                PIN-kód együtt kell.
              </p>
            </div>
          </div>

          <form onSubmit={handleRegister} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="family-name" className="block text-xs font-medium text-slate-700 mb-1">
                  A család neve
                </label>
                <input
                  id="family-name"
                  type="text"
                  required
                  value={familyName}
                  onChange={(e) => {
                    setError(null);
                    setFamilyName(e.target.value);
                  }}
                  placeholder="Pl. Kovácsék"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label htmlFor="parent-name-reg" className="block text-xs font-medium text-slate-700 mb-1">
                  A szülő neve
                </label>
                <input
                  id="parent-name-reg"
                  type="text"
                  required
                  value={parentName}
                  onChange={(e) => {
                    setError(null);
                    setParentName(e.target.value);
                  }}
                  placeholder="Pl. Kovács Péter"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label htmlFor="reg-pin" className="block text-xs font-medium text-slate-700 mb-1">
                  PIN-kód (4–8 számjegy)
                </label>
                <input
                  id="reg-pin"
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={8}
                  required
                  value={pin}
                  onChange={(e) => {
                    setError(null);
                    setPin(e.target.value.replace(/\D/g, ''));
                  }}
                  placeholder="••••"
                  className="w-full px-4 py-2.5 text-center text-xl tracking-[0.4em] font-mono tabular-nums bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label htmlFor="reg-pin-again" className="block text-xs font-medium text-slate-700 mb-1">
                  PIN-kód újra
                </label>
                <input
                  id="reg-pin-again"
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={8}
                  required
                  value={pinAgain}
                  onChange={(e) => {
                    setError(null);
                    setPinAgain(e.target.value.replace(/\D/g, ''));
                  }}
                  placeholder="••••"
                  className="w-full px-4 py-2.5 text-center text-xl tracking-[0.4em] font-mono tabular-nums bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-medium text-slate-700 mb-1">
                E-mail cím (nem kötelező)
              </label>
              <input
                id="reg-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setError(null);
                  setEmail(e.target.value);
                }}
                placeholder="pelda@email.hu"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <p className="mt-1 text-xs text-slate-500">
                Csak akkor kérjük, ha szeretné, hogy hibabejelentésnél vissza tudjunk írni.
              </p>
            </div>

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
              disabled={busy}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
            >
              {busy ? 'Létrehozás...' : 'Család létrehozása'}
            </button>
          </form>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Már van saját linkem</h2>
          <form onSubmit={handleOpen} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={openLink}
              onChange={(e) => {
                setOpenError(null);
                setOpenLink(e.target.value);
              }}
              placeholder="Pl. gyerekzar.vercel.app/cs/kovacsek-k7m2"
              className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg transition-colors"
            >
              Megnyitás
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
          {openError && <p className="text-sm text-red-700">{openError}</p>}
        </div>
      </main>

      <footer className="py-4 px-6 text-center text-xs text-slate-400">
        GyerekZár · Egyszerű szülői felügyelet
      </footer>
    </div>
  );
};
