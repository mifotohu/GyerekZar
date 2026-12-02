import React, { useEffect, useMemo, useState } from 'react';
import {
  BatteryCharging,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  KeyRound,
  Link2,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import type { ChildDevice } from '../types/parental';
import { fetchApkConfigApi } from '../lib/api';
import { generateInstallGuideText } from '../lib/installGuideText';
import { PWAInstallButton } from './PWAInstallButton';

interface AndroidApkExportPanelProps {
  device: ChildDevice;
  isPublicPreview?: boolean;
  onOpenAuth?: () => void;
  onOpenChildMode?: () => void;
}

export const AndroidApkExportPanel: React.FC<AndroidApkExportPanelProps> = ({
  device,
  isPublicPreview = false,
  onOpenAuth,
  onOpenChildMode,
}) => {
  const [apkDownloadUrl, setApkDownloadUrl] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<'parent' | 'child' | 'apk' | 'guide' | null>(null);

  const parentUrl = window.location.origin;
  const childUrl = `${window.location.origin}/?mode=child`;

  useEffect(() => {
    let mounted = true;
    fetchApkConfigApi()
      .then((res) => {
        if (!mounted) return;
        setApkDownloadUrl(res.apkDownloadUrl);
      })
      .catch(() => {
        // Ignore silent fetch error on initial render
      });
    return () => {
      mounted = false;
    };
  }, []);

  const plainTextGuide = useMemo(
    () =>
      generateInstallGuideText({
        serverUrl: parentUrl,
        apkDownloadUrl,
      }),
    [parentUrl, apkDownloadUrl]
  );

  const copyText = async (
    key: 'parent' | 'child' | 'apk' | 'guide',
    text: string
  ) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedUrl(key);
    window.setTimeout(() => setCopiedUrl(null), 2000);
  };

  return (
    <div className="space-y-8">
      {/* HERO SECTION: Full-width intro text on top, buttons cleanly underneath */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 shadow-xs space-y-6">
        <div className="space-y-3 max-w-3xl">
          <div className="text-xs font-semibold uppercase tracking-wider text-blue-700">
            GyerekZár Beüzemelési Útmutató
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Telepítés a telefonokra (Play Áruház nélkül)
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            {apkDownloadUrl
              ? 'Töltsd le a GyerekZár alkalmazást közvetlenül a gyerek Android telefonjára, tedd ki a szülői vezérlőt ikonként a saját telefonodra, majd kapcsold össze őket a 6 jegyű kóddal.'
              : 'Tedd ki a szülői vezérlőt ikonként a saját telefonod kezdőképernyőjére, a gyerek telefonján pedig a Play Áruház nélküli telepítővel vagy a böngészős tesztnézettel tudod elindítani a felügyeletet.'}
          </p>
        </div>

        {/* Action Buttons cleanly placed BELOW the text */}
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 pt-1">
          {apkDownloadUrl ? (
            <a
              href={apkDownloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-xl transition-colors text-center"
            >
              <Download className="w-4 h-4 shrink-0" />
              GyerekZár alkalmazás letöltése (.apk)
            </a>
          ) : onOpenChildMode ? (
            <button
              type="button"
              onClick={onOpenChildMode}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-xl transition-colors"
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              Gyerek telefon azonnali kipróbálása
            </button>
          ) : (
            <a
              href={childUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-xl transition-colors"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              Gyerek telefon teszt megnyitása
            </a>
          )}

          <a
            href="/api/telepitesi-utmutato"
            download="GyerekZar-Telepitesi-Utmutato.txt"
            className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-white border border-slate-300 hover:bg-slate-50 text-slate-900 text-sm font-semibold rounded-xl transition-colors"
          >
            <FileText className="w-4 h-4 text-slate-600 shrink-0" />
            Útmutató letöltése (.txt)
          </a>

          {isPublicPreview && onOpenAuth && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center justify-center px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-900 text-sm font-semibold rounded-xl transition-colors"
            >
              Szülői regisztráció / Belépés
            </button>
          )}
        </div>

        {/* Shareable Links Grid */}
        <div className="pt-4 border-t border-slate-200 space-y-3">
          {apkDownloadUrl && (
            <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-blue-900">
                  Közvetlen telefonos letöltési link (nyisd meg a gyerek telefonján)
                </span>
                <button
                  type="button"
                  onClick={() => copyText('apk', apkDownloadUrl)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 shrink-0"
                >
                  {copiedUrl === 'apk' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedUrl === 'apk' ? 'Másolva' : 'Link másolása'}
                </button>
              </div>
              <div className="text-xs font-mono text-slate-800 break-all bg-white border border-blue-200 rounded-lg px-3 py-2">
                {apkDownloadUrl}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Szülői felület linkje (saját telefonodra)
                </span>
                <button
                  type="button"
                  onClick={() => copyText('parent', parentUrl)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 shrink-0"
                >
                  {copiedUrl === 'parent' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedUrl === 'parent' ? 'Másolva' : 'Link másolása'}
                </button>
              </div>
              <div className="text-xs font-mono text-slate-700 break-all bg-white border border-slate-200 rounded-lg px-3 py-2">
                {parentUrl}
              </div>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Gyerek telefon teszt link (böngészőből)
                </span>
                <button
                  type="button"
                  onClick={() => copyText('child', childUrl)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 shrink-0"
                >
                  {copiedUrl === 'child' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedUrl === 'child' ? 'Másolva' : 'Link másolása'}
                </button>
              </div>
              <div className="text-xs font-mono text-slate-700 break-all bg-white border border-slate-200 rounded-lg px-3 py-2">
                {childUrl}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 1 (BLUE): Parent Home-Screen Icon Placement */}
      <section className="bg-blue-50/70 border border-blue-200 rounded-2xl p-5 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-blue-200/80 pb-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="text-xs font-bold uppercase tracking-wider text-blue-700">
              1. témakör · Szülői telefon beállítása
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Szülői vezérlőoldal kirakása külön ikonként a saját mobilodra
            </h2>
            <p className="text-sm text-slate-700 leading-relaxed">
              A szülői telefonra nem kell APK-t telepíteni. Ha kirakod az oldalt a kezdőképernyődre,
              egy kék GyerekZár ikont kapsz, ami teljes képernyőn, böngésző címsor nélkül nyílik meg
              — pontosan úgy, mint egy Play Áruházas alkalmazás.
            </p>
          </div>
          <div className="shrink-0">
            <PWAInstallButton />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm text-slate-700 leading-relaxed">
          <div className="p-4 sm:p-5 bg-white border border-blue-100 rounded-xl space-y-2.5 shadow-2xs">
            <div className="font-semibold text-sm text-blue-900">
              Android (Google Chrome)
            </div>
            <ol className="list-decimal list-inside space-y-1.5 text-xs">
              <li>Nyisd meg a fenti szülői linket a telefonod Chrome böngészőjében.</li>
              <li>
                Koppints a jobb felső sarokban a{' '}
                <span className="font-semibold text-slate-900">három pöttyre (⋮)</span>.
              </li>
              <li>
                Válaszd az{' '}
                <span className="font-semibold text-slate-900">Alkalmazás telepítése</span> vagy a{' '}
                <span className="font-semibold text-slate-900">
                  Hozzáadás a kezdőképernyőhöz
                </span>{' '}
                menüpontot.
              </li>
              <li>
                Nyomd meg a{' '}
                <span className="font-semibold text-slate-900">Telepítés / Hozzáadás</span> gombot.
                Ha nem látod az első oldalon, lapozz jobbra!
              </li>
            </ol>
          </div>

          <div className="p-4 sm:p-5 bg-white border border-blue-100 rounded-xl space-y-2.5 shadow-2xs">
            <div className="font-semibold text-sm text-blue-900">
              Samsung telefon (Samsung böngésző)
            </div>
            <ol className="list-decimal list-inside space-y-1.5 text-xs">
              <li>Nyisd meg a szülői linket a Samsung Internet böngészőben.</li>
              <li>
                Koppints alul a jobb sarokban a{' '}
                <span className="font-semibold text-slate-900">három vonalra (☰)</span>.
              </li>
              <li>
                Válaszd az{' '}
                <span className="font-semibold text-slate-900">Oldal hozzáadása ide</span>{' '}
                lehetőséget, majd a{' '}
                <span className="font-semibold text-slate-900">Kezdőképernyő</span> opciót.
              </li>
              <li>
                Hagyd a nevét GyerekZár-nak, és koppints a{' '}
                <span className="font-semibold text-slate-900">Hozzáadás</span> gombra.
              </li>
            </ol>
          </div>

          <div className="p-4 sm:p-5 bg-white border border-blue-100 rounded-xl space-y-2.5 shadow-2xs">
            <div className="font-semibold text-sm text-blue-900">
              iPhone / iPad (Safari böngésző)
            </div>
            <ol className="list-decimal list-inside space-y-1.5 text-xs">
              <li>
                iPhone-on a <span className="font-semibold text-slate-900">Safari</span>{' '}
                böngészőben nyisd meg a szülői linket (ne Chrome-ban!).
              </li>
              <li>
                Koppints alul középen a{' '}
                <span className="font-semibold text-slate-900">Megosztás</span> ikonra (négyzet
                felfelé mutató nyíllal).
              </li>
              <li>
                Görgess lejjebb a menüben, és válaszd a{' '}
                <span className="font-semibold text-slate-900">Főképernyőhöz adás</span>{' '}
                opciót.
              </li>
              <li>
                Jobb felül koppints a{' '}
                <span className="font-semibold text-slate-900">Hozzáadás</span> gombra.
              </li>
            </ol>
          </div>
        </div>

        <div className="px-4 py-3 bg-white border border-blue-200 rounded-xl text-xs text-slate-700 leading-relaxed">
          <span className="font-semibold text-blue-900">Tipp több szülő esetén:</span> Mindkét
          szülő (anya és apa) kirakhatja ezt az ikont a saját telefonjára. Ugyanazzal a szülői
          PIN-kóddal mindketten ugyanazokat a gyerek profilokat látják és vezérelhetik.
        </div>
      </section>

      {/* SECTION 2 (EMERALD): Child Phone APK Installation & Pairing */}
      <section className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-5 sm:p-8 space-y-5">
        <div className="space-y-1.5 border-b border-emerald-200/80 pb-4">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">
            2. témakör · Gyerek telefon telepítése
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            Alkalmazás telepítése a gyerek Android mobiljára és összekapcsolás
          </h2>
          <p className="text-sm text-slate-700">
            A gyerek telefonján nincs szükség Google Play Áruházra — közvetlenül az APK fájllal
            telepíthető, majd a 6 jegyű kóddal kapcsolódik a szülői felülethez.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-5 bg-white border border-emerald-200 rounded-xl space-y-2.5 shadow-2xs">
            <div className="text-xs font-bold text-emerald-700">
              1. lépés · Letöltés és telepítés
            </div>
            <h3 className="text-base font-semibold text-slate-900">
              Nyisd meg a letöltött telepítőt
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed">
              Nyisd meg a kész <span className="font-mono">.apk</span> letöltési linket a gyerek
              telefonján (vagy koppints a letöltött fájlra a{' '}
              <span className="font-medium">Fájlkezelő / Letöltések</span> mappában). Ha a telefon
              biztonsági figyelmeztetést mutat, koppints a{' '}
              <span className="font-medium">Beállítások</span> gombra, kapcsold be az{' '}
              <span className="font-medium">Engedélyezés ebből a forrásból</span> opciót, majd
              válaszd a <span className="font-medium">Telepítés</span> gombot.
            </p>
          </div>

          <div className="p-5 bg-white border border-emerald-200 rounded-xl space-y-2.5 shadow-2xs">
            <div className="text-xs font-bold text-emerald-700">
              2. lépés · Csatlakoztatás kóddal
            </div>
            <h3 className="text-base font-semibold text-slate-900">
              Írd be a telefonon a 6 jegyű kódot
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed">
              Indítsd el a <span className="font-medium">GyerekZár</span> alkalmazást a gyerek
              telefonján. Először adj meg egy szülői PIN-kódot a telefonon, majd írd be a szülői
              felületről leolvasott 6 jegyű kódot, és koppints a{' '}
              <span className="font-medium">Készülék összekapcsolása</span> gombra. Több gyerek
              esetén minden telefonon a saját 6 jegyű kódját add meg.
            </p>
          </div>
        </div>

        <div className="p-5 bg-white border border-emerald-200 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-emerald-700 shrink-0" />
              Jelenleg kiválasztott telefon összekapcsoló kódja
            </div>
            <p className="text-xs text-slate-600">
              Regisztráció és belépés után minden gyerek telefonjához saját kódot adhatsz hozzá.
            </p>
          </div>
          <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl shrink-0 self-start sm:self-auto">
            <div className="flex items-center gap-1.5 text-xs text-emerald-800">
              <Link2 className="w-3.5 h-3.5" />
              <span>{device.childName} kódja</span>
            </div>
            <div className="text-2xl font-mono tabular-nums font-bold tracking-widest text-emerald-900 mt-0.5">
              {device.pairingCode}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3 (AMBER): 3 Required Android Permissions */}
      <section className="bg-amber-50/60 border border-amber-200 rounded-2xl p-5 sm:p-8 space-y-5">
        <div className="flex items-start gap-3 border-b border-amber-200/80 pb-4">
          <ShieldCheck className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-800">
              3. témakör · Védelem és jogosultságok
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              A 3 kötelező telefonos engedély bekapcsolása a gyerek telefonján
            </h2>
            <p className="text-sm text-slate-700">
              Ezeket a kapcsolókat egyszer kell engedélyezni az Android Beállításokban, hogy a gyerek
              ne tudja letörölni az appot, és a távoli zárolás azonnal működjön.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="p-5 bg-white border border-amber-200 rounded-xl space-y-1.5">
            <div className="text-sm font-semibold text-slate-900">
              1. Képernyőzárolási engedély (Eszközadminisztrátor)
            </div>
            <p className="text-sm text-slate-600">
              <span className="font-medium text-slate-800">Mire való?</span> Ettől tudod távolról
              azonnal lezárni a telefont, és megakadályozza, hogy a gyerek törölje az alkalmazást.
            </p>
            <p className="text-sm text-slate-700">
              <span className="font-medium text-slate-900">Hol találod a telefonon?</span>{' '}
              <span className="font-medium">
                Beállítások → Biztonság és adatvédelem → További biztonsági beállítások →
                Eszközadminisztrátor alkalmazások → GyerekZár → Aktiválás
              </span>
              .
            </p>
          </div>

          <div className="p-5 bg-white border border-amber-200 rounded-xl space-y-1.5">
            <div className="text-sm font-semibold text-slate-900">
              2. Alkalmazásfigyelő engedély (Kisegítő lehetőségek)
            </div>
            <p className="text-sm text-slate-600">
              <span className="font-medium text-slate-800">Mire való?</span> Ez figyeli, amikor a
              gyerek megnyit egy játékot vagy közösségi appot, és azonnal megállítja a tiltott vagy
              lejárt idejű programokat.
            </p>
            <p className="text-sm text-slate-700">
              <span className="font-medium text-slate-900">Hol találod a telefonon?</span>{' '}
              <span className="font-medium">
                Beállítások → Kisegítő lehetőségek → Telepített (vagy Letöltött) alkalmazások →
                GyerekZár → Kapcsoló bekapcsolása
              </span>
              .
            </p>
          </div>

          <div className="p-5 bg-white border border-amber-200 rounded-xl space-y-1.5">
            <div className="text-sm font-semibold text-slate-900">
              3. Képernyőidő-mérő engedély (Használati adatok hozzáférés)
            </div>
            <p className="text-sm text-slate-600">
              <span className="font-medium text-slate-800">Mire való?</span> Ebből számolja ki a
              telefon pontosan, hány percet volt használva a kijelző és az egyes alkalmazások.
            </p>
            <p className="text-sm text-slate-700">
              <span className="font-medium text-slate-900">Hol találod a telefonon?</span>{' '}
              <span className="font-medium">
                Beállítások → Alkalmazások → Speciális hozzáférés (jobb felső sarok menü) →
                Használati adatokhoz való hozzáférés → GyerekZár engedélyezése
              </span>
              .
            </p>
          </div>

          <div className="p-5 bg-white border border-amber-300 rounded-xl space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
              <BatteryCharging className="w-4 h-4 text-amber-700 shrink-0" />
              Fontos tipp: Akkumulátor-kímélő kikapcsolása (Samsung, Xiaomi, Redmi telefonokon)
            </div>
            <p className="text-sm text-slate-700">
              Hogy a telefon ne kapcsolja ki a háttérben a szülői felügyeletet:{' '}
              <span className="font-medium">
                Beállítások → Alkalmazások → GyerekZár → Akkumulátor → válaszd a „Korlátlan”
                (nincs korlátozás) opciót
              </span>
              .
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 4 (SLATE): Shareable Plain-Text (.txt) Guide */}
      <section className="bg-slate-100/80 border border-slate-300 rounded-2xl p-5 sm:p-8 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-300/80 pb-4">
          <div className="space-y-1">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              4. témakör · Megosztás és mentés
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Sima szöveges (.txt) telepítési és használati útmutató
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Tiszta szöveges verzió (HTML kód nélkül): egy kattintással bemásolhatod Google
              Docs-ba, Messengerbe, Viberbe vagy WhatsAppba, vagy letöltheted .txt fájlként.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => copyText('guide', plainTextGuide)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap"
            >
              {copiedUrl === 'guide' ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedUrl === 'guide' ? 'Útmutató kimásolva!' : 'Teljes szöveg másolása'}
            </button>

            <a
              href="/api/telepitesi-utmutato"
              download="GyerekZar-Telepitesi-Utmutato.txt"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Letöltés (.txt)
            </a>
          </div>
        </div>

        <textarea
          readOnly
          aria-label="Telepítési és felhasználási útmutató szövege"
          value={plainTextGuide}
          onClick={(e) => e.currentTarget.select()}
          rows={15}
          className="w-full p-4 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600 resize-y"
        />
      </section>
    </div>
  );
};
