import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpCircle,
  Check,
  Copy,
  Download,
  FileText,
  Trash2,
} from 'lucide-react';
import type { ChildDevice } from '../types/parental';
import { fetchApkConfigApi } from '../lib/api';
import { generateInstallGuideText } from '../lib/installGuideText';
import { PWAInstallButton } from './PWAInstallButton';

const DEFAULT_APK_URL =
  'https://github.com/mifotohu/GyerekZar/releases/latest/download/gyerekzar.apk';

interface AndroidApkExportPanelProps {
  token?: string | null;
  device?: ChildDevice | null;
  serverUrl?: string;
  initialApkUrl?: string | null;
  latestApkVersionName?: string;
  hasAppUpdate?: boolean;
  isPublicPreview?: boolean;
  onOpenAuth?: () => void;
}

export const AndroidApkExportPanel: React.FC<AndroidApkExportPanelProps> = ({
  device = null,
  serverUrl: serverUrlProp,
  initialApkUrl = null,
  latestApkVersionName = '1.7.0',
  hasAppUpdate = false,
  isPublicPreview = false,
  onOpenAuth,
}) => {
  const [apkDownloadUrl, setApkDownloadUrl] = useState<string>(
    initialApkUrl || DEFAULT_APK_URL
  );
  const [copiedKey, setCopiedKey] = useState<'server' | 'code' | 'apk' | 'guide' | null>(null);

  const serverUrl = (serverUrlProp || window.location.origin).replace(/\/+$/, '');
  const isPrivateDevHost = serverUrl.includes('ais-dev-');

  useEffect(() => {
    let mounted = true;
    fetchApkConfigApi()
      .then((res) => {
        if (!mounted) return;
        if (res.apkDownloadUrl) {
          setApkDownloadUrl(res.apkDownloadUrl);
        }
      })
      .catch(() => {
        // Silent fallback to default GitHub Release URL
      });
    return () => {
      mounted = false;
    };
  }, []);

  const plainTextGuide = useMemo(
    () =>
      generateInstallGuideText({
        serverUrl,
        apkDownloadUrl,
      }),
    [serverUrl, apkDownloadUrl]
  );

  const copyText = async (
    key: 'server' | 'code' | 'apk' | 'guide',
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
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Primary Action Card: APK Download + Guide */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Telepítés a telefonokra
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            Kövesse az alábbi egyszerű lépéseket. A szülői telefonra elég kirakni a kezdőképernyőre
            a weboldal ikonját, a gyerek Android telefonjára pedig telepíteni a GyerekZár appot.
          </p>
        </div>

        {hasAppUpdate && (
          <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-300 rounded-lg text-sm text-amber-950">
            <ArrowUpCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-semibold">
                Új GyerekZár verzió érhető el (v{latestApkVersionName})
              </div>
              <p className="text-xs text-amber-900 leading-relaxed">
                A gyerek telefonján régebbi verzió fut. Nyissa meg rajta a GyerekZár appot, és
                koppintson a <strong>Frissítés letöltése böngészőben</strong> gombra (vagy töltse
                le itt az új APK-t). Ha frissítéskor <em>csomagütközést</em> ír a telefon, egyszer
                törölje a régi appot (előtte kapcsolja ki az Eszközadminisztrátor jogot), majd
                telepítse az újat.
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
          <a
            href={apkDownloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" />
            GyerekZár alkalmazás letöltése (.apk)
          </a>

          <a
            href="/api/telepitesi-utmutato"
            download="GyerekZar-Telepitesi-Utmutato.txt"
            className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-medium rounded-lg transition-colors whitespace-nowrap"
          >
            <FileText className="w-4 h-4 text-slate-500 shrink-0" />
            Útmutató mentése (.txt)
          </a>

          {isPublicPreview && onOpenAuth && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center justify-center px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-900 text-sm font-medium rounded-lg transition-colors whitespace-nowrap"
            >
              Szülői belépés
            </button>
          )}
        </div>
      </section>

      {/* Step 1: Parent Phone */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-slate-900">
              1. Szülői telefon beállítása
            </h2>
            <p className="text-sm text-slate-600">
              A saját telefonjára nem kell semmit letölteni — tegye ki ezt az oldalt ikonként a
              kezdőképernyőre.
            </p>
          </div>
          <PWAInstallButton />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-3 border-t border-slate-100 text-sm text-slate-600 leading-relaxed">
          <div>
            <div className="font-semibold text-slate-900 mb-1">Android (Chrome)</div>
            Jobb felül 3 pötty (⋮) → <span className="text-slate-900 font-medium">Alkalmazás telepítése</span>{' '}
            vagy <span className="text-slate-900 font-medium">Hozzáadás a kezdőképernyőhöz</span>.
          </div>
          <div>
            <div className="font-semibold text-slate-900 mb-1">Samsung telefon</div>
            Jobb alul 3 vonal (☰) → <span className="text-slate-900 font-medium">Oldal hozzáadása ide</span>{' '}
            → <span className="text-slate-900 font-medium">Kezdőképernyő</span>.
          </div>
          <div>
            <div className="font-semibold text-slate-900 mb-1">iPhone / iPad (Safari)</div>
            Alul középen <span className="text-slate-900 font-medium">Megosztás</span> →{' '}
            <span className="text-slate-900 font-medium">Főképernyőhöz adás</span>.
          </div>
        </div>
      </section>

      {/* Step 2: Child Phone Pairing */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-slate-900">
            2. Gyerek telefon telepítése és összekapcsolása
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Töltse le és telepítse a <span className="font-medium text-slate-900">gyerekzar.apk</span>{' '}
            fájlt a gyerek Android telefonjára (Android 7.0+). Ha a Google Play Protect biztonsági
            üzenetet mutat, koppintson a{' '}
            <span className="font-medium text-slate-900">További részletek</span> →{' '}
            <span className="font-medium text-slate-900">Telepítés mindenképp</span> opcióra.
          </p>
        </div>

        {isPrivateDevHost && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-900 leading-relaxed">
            <span className="font-semibold">Fontos:</span> Ez a szerkesztői előnézeti cím bejelentkezést
            kér, ezért a gyerek telefonja innen még nem tud csatlakozni. Előbb tegye közzé az appot
            a jobb felső <strong>Publish</strong> gombbal, majd a publikus linket írja be a gyerek
            appjában a <strong>Szervercím módosítása</strong> mezőbe.
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500">
                Kapcsolódási cím (a gyerek appban: Szervercím módosítása)
              </span>
              {!isPrivateDevHost && (
                <button
                  type="button"
                  onClick={() => copyText('server', serverUrl)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 shrink-0"
                >
                  {copiedKey === 'server' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'server' ? 'Másolva' : 'Másolás'}
                </button>
              )}
            </div>
            {isPrivateDevHost ? (
              <div className="px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 leading-relaxed">
                A <strong>Publish</strong> gomb megnyomása után itt jelenik meg a másolható
                nyilvános cím.
              </div>
            ) : (
              <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 break-all">
                {serverUrl}
              </div>
            )}
          </div>

          {device ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  6 jegyű kód ({device.childName})
                </span>
                <button
                  type="button"
                  onClick={() => copyText('code', device.pairingCode)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 shrink-0"
                >
                  {copiedKey === 'code' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'code' ? 'Másolva' : 'Másolás'}
                </button>
              </div>
              <div className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xl font-mono tabular-nums font-bold tracking-[0.2em] text-slate-900">
                {device.pairingCode}
              </div>
            </div>
          ) : (
            <div className="flex items-center text-sm text-slate-500">
              A 6 jegyű összekapcsoló kód belépés után látszik a szülői felületen.
            </div>
          )}
        </div>
      </section>

      {/* Step 3: 4 Permissions */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-slate-900">
            3. A 4 engedély bekapcsolása a gyerek telefonján
          </h2>
          <p className="text-sm text-slate-600">
            A gyerek telefonján megnyitott app sorban mutatja, melyik hiányzik még (piros X). Csak
            koppintson rájuk egymás után, amíg mind zöld pipa nem lesz.
          </p>
        </div>

        <ol className="divide-y divide-slate-100 text-sm">
          <li className="py-3">
            <span className="font-semibold text-slate-900">1. Megjelenítés más appok felett</span>
            <p className="text-slate-600 mt-0.5">
              Ettől ugrik fel a tiltó képernyő a letiltott alkalmazások elé.
            </p>
          </li>
          <li className="py-3">
            <span className="font-semibold text-slate-900">
              2. Alkalmazásfigyelő (Kisegítő lehetőségek)
            </span>
            <p className="text-slate-600 mt-0.5">
              Ez észleli a tiltott appok indítását. Ha a kapcsoló szürke (Android 13–15), koppintson
              az appban az <span className="font-medium text-slate-900">App infó</span> gombra →
              jobb felül 3 pötty (⋮) →{' '}
              <span className="font-medium text-slate-900">Korlátozott beállítások engedélyezése</span>.
            </p>
          </li>
          <li className="py-3">
            <span className="font-semibold text-slate-900">3. Eszközadminisztrátor</span>
            <p className="text-slate-600 mt-0.5">
              Ettől lehet távolról azonnal zárolni a telefont, és ez védi az appot az engedély
              nélküli törléstől.
            </p>
          </li>
          <li className="py-3">
            <span className="font-semibold text-slate-900">4. Használati adatok hozzáférés</span>
            <p className="text-slate-600 mt-0.5">
              Ebből számolja a napi képernyőidőt — internet nélkül is helyben működik.
            </p>
          </li>
          <li className="pt-3">
            <span className="font-semibold text-slate-900">
              Ajánlott: Akkumulátor → Korlátlan
            </span>
            <p className="text-slate-600 mt-0.5">
              Samsung, Xiaomi és Redmi telefonokon így nem állítja le a rendszer a háttérben.
            </p>
          </li>
        </ol>
      </section>

      {/* Step 4: How to Uninstall */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <Trash2 className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-slate-900">
              Hogyan tudja a szülő törölni az appot a gyerek telefonjáról?
            </h2>
            <p className="text-sm text-slate-600">
              Mivel az app védve van a véletlen törlés ellen, először ki kell kapcsolni az
              eszközadminisztrátori jogot:
            </p>
          </div>
        </div>

        <ol className="list-decimal list-inside space-y-2 text-sm text-slate-700 leading-relaxed pl-1">
          <li>
            Nyissa meg a gyerek telefonján a <span className="font-medium text-slate-900">Beállítások</span> menüt.
          </li>
          <li>
            Lépjen a <span className="font-medium text-slate-900">Biztonság</span> →{' '}
            <span className="font-medium text-slate-900">Eszközadminisztrátori alkalmazások</span>{' '}
            menüpontba (a legkönnyebb a Beállítások keresőjébe beírni, hogy{' '}
            <span className="font-mono text-xs text-slate-900">admin</span>).
          </li>
          <li>
            Koppintson a <span className="font-medium text-slate-900">GyerekZár</span> sorra, és
            nyomja meg a <span className="font-medium text-slate-900">Kikapcsolás</span> gombot.
          </li>
          <li>
            Ezután a megszokott módon törölhető: tartsa nyomva a GyerekZár ikont →{' '}
            <span className="font-medium text-slate-900">Eltávolítás</span> →{' '}
            <span className="font-medium text-slate-900">OK</span>.
          </li>
        </ol>
      </section>

      {/* Plain Text Guide */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Nyomtatható / megosztható útmutató
            </h2>
            <p className="text-xs text-slate-500">
              Egy kattintással kimásolhatja vagy elmentheti sima szövegként (.txt).
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => copyText('guide', plainTextGuide)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap"
            >
              {copiedKey === 'guide' ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedKey === 'guide' ? 'Kimásolva' : 'Szöveg másolása'}
            </button>
            <a
              href="/api/telepitesi-utmutato"
              download="GyerekZar-Telepitesi-Utmutato.txt"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-medium rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Letöltés (.txt)
            </a>
          </div>
        </div>

        <textarea
          readOnly
          aria-label="Telepítési útmutató szövege"
          value={plainTextGuide}
          onClick={(e) => e.currentTarget.select()}
          rows={12}
          className="w-full p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-700 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600 resize-y"
        />
      </section>
    </div>
  );
};
