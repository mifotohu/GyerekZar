import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Link2,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import type { AndroidFileEntry, ChildDevice } from '../types/parental';
import {
  fetchAndroidFilesApi,
  fetchApkConfigApi,
  updateApkConfigApi,
} from '../lib/api';
import { PWAInstallButton } from './PWAInstallButton';

interface AndroidApkExportPanelProps {
  device: ChildDevice;
  token?: string | null;
  isPublicPreview?: boolean;
  onOpenAuth?: () => void;
  onOpenChildMode?: () => void;
}

const GITHUB_WORKFLOW_YAML = `name: Build GyerekZar Android APK

on:
  workflow_dispatch:
  push:
    branches: [ main, master ]

permissions:
  contents: write

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
      - name: Generate Android project
        run: node --experimental-strip-types scripts/export-android-project.ts
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 17
      - name: Configure Android SDK and accept licenses
        run: |
          SDK_DIR="\${ANDROID_HOME:-\${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
          echo "ANDROID_HOME=$SDK_DIR" >> "$GITHUB_ENV"
          echo "ANDROID_SDK_ROOT=$SDK_DIR" >> "$GITHUB_ENV"
          SDKMANAGER=$(command -v sdkmanager || find "$SDK_DIR" -name sdkmanager -type f 2>/dev/null | head -n 1 || true)
          if [ -n "$SDKMANAGER" ]; then
            yes | "$SDKMANAGER" --licenses >/dev/null 2>&1 || true
            "$SDKMANAGER" "platform-tools" "platforms;android-35" "build-tools;35.0.0" || true
          fi
      - uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: 8.9
      - name: Build GyerekZar.apk
        working-directory: android-dist
        run: |
          gradle assembleDebug
          cp app/build/outputs/apk/debug/app-debug.apk ../GyerekZar.apk
      - uses: actions/upload-artifact@v4
        with:
          name: GyerekZar-APK
          path: GyerekZar.apk
      - name: Publish public direct APK download link
        env:
          GH_TOKEN: \${{ secrets.GITHUB_TOKEN }}
        run: |
          gh release upload latest GyerekZar.apk --clobber || gh release create latest GyerekZar.apk --title "GyerekZar Android APK" --notes "Play Aruhaz nelkuli telepito" --latest`;

export const AndroidApkExportPanel: React.FC<AndroidApkExportPanelProps> = ({
  device,
  token = null,
  isPublicPreview = false,
  onOpenAuth,
  onOpenChildMode,
}) => {
  const [apkDownloadUrl, setApkDownloadUrl] = useState<string | null>(null);
  const [apkInput, setApkInput] = useState('');
  const [savingApkUrl, setSavingApkUrl] = useState(false);
  const [apkUrlMessage, setApkUrlMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const [showOwnerSetup, setShowOwnerSetup] = useState(false);
  const [showDeveloper, setShowDeveloper] = useState(false);
  const [files, setFiles] = useState<AndroidFileEntry[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedWorkflow, setCopiedWorkflow] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<'parent' | 'child' | 'apk' | null>(null);

  const parentUrl = window.location.origin;
  const childUrl = `${window.location.origin}/?mode=child`;

  useEffect(() => {
    let mounted = true;
    fetchApkConfigApi()
      .then((res) => {
        if (!mounted) return;
        setApkDownloadUrl(res.apkDownloadUrl);
        setApkInput(res.apkDownloadUrl || '');
        if (!res.apkDownloadUrl) {
          setShowOwnerSetup(true);
        }
      })
      .catch(() => {
        // Ignore silent fetch error on initial render
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!showDeveloper || files.length > 0) return;
    let mounted = true;
    setLoading(true);
    fetchAndroidFilesApi()
      .then((res) => {
        if (!mounted) return;
        setFiles(res.files);
        if (res.files.length > 0) {
          setSelectedPath(res.files[0].path);
        }
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : 'Nem sikerült a fájlok betöltése.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [showDeveloper, files.length]);

  const activeFile = files.find((f) => f.path === selectedPath) || files[0];

  const handleCopy = async () => {
    if (!activeFile) return;
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleCopyLink = async (type: 'parent' | 'child' | 'apk', url: string) => {
    await navigator.clipboard.writeText(url);
    setCopiedUrl(type);
    window.setTimeout(() => setCopiedUrl(null), 1800);
  };

  const handleSaveApkUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setApkUrlMessage(null);
    setSavingApkUrl(true);
    try {
      const res = await updateApkConfigApi(token, apkInput);
      setApkDownloadUrl(res.apkDownloadUrl);
      setApkInput(res.apkDownloadUrl || '');
      setApkUrlMessage({
        type: 'ok',
        text: res.apkDownloadUrl
          ? 'A közvetlen telefonos APK letöltési link elmentve. Mostantól a szülők közvetlenül innen tölthetik le.'
          : 'A közvetlen APK link törölve.',
      });
    } catch (err) {
      setApkUrlMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Nem sikerült elmenteni a linket.',
      });
    } finally {
      setSavingApkUrl(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Main Parent-Friendly Guide */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="space-y-1.5 max-w-2xl">
            <h2 className="text-xl font-semibold text-slate-900">
              Telepítés a gyerek telefonjára (Play Áruház nélkül)
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {apkDownloadUrl
                ? 'Töltse le az alkalmazást közvetlenül a gyerek Android telefonjára, majd kapcsolja össze ezzel a szülői felülettel a 6 jegyű kóddal.'
                : 'A böngészős gyerek-nézettel azonnal kipróbálhatja a zárolást és a szűrést telepítés nélkül. Valódi Android telefonra való telepítéshez lent 1 lépésben beállítható a közvetlen letöltési link.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {apkDownloadUrl ? (
              <a
                href={apkDownloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                GyerekZár alkalmazás letöltése (.apk)
              </a>
            ) : onOpenChildMode ? (
              <button
                type="button"
                onClick={onOpenChildMode}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                <Smartphone className="w-4 h-4" />
                Gyerek telefon azonnali kipróbálása
              </button>
            ) : (
              <a
                href={childUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-4 h-4" />
                Gyerek telefon teszt megnyitása
              </a>
            )}

            <a
              href="/api/telepitesi-utmutato"
              download="GyerekZar-Telepitesi-Utmutato.html"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-900 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
            >
              <FileText className="w-4 h-4 text-slate-600" />
              Telepítési útmutató letöltése
            </a>

            {isPublicPreview && onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center justify-center px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-900 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                Szülői regisztráció / Belépés
              </button>
            )}
          </div>
        </div>

        {/* Direct APK Link Box if Configured */}
        {apkDownloadUrl && (
          <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-blue-900">
                Közvetlen telefonos letöltési link (ezt nyissa meg a gyerek telefonján)
              </span>
              <button
                type="button"
                onClick={() => handleCopyLink('apk', apkDownloadUrl)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"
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

        {/* Shareable Parent & Child Browser Links */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Szülői felület linkje (regisztráció és vezérlés)
              </span>
              <button
                type="button"
                onClick={() => handleCopyLink('parent', parentUrl)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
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
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Gyerek telefon teszt link (böngészőből azonnal működik)
              </span>
              <button
                type="button"
                onClick={() => handleCopyLink('child', childUrl)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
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

        {/* Pin Parent Dashboard to Phone Home Screen as App Icon */}
        <div className="p-5 bg-blue-50/50 border border-blue-200 rounded-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Szülői vezérlőoldal kirakása ikonként a saját telefonod kezdőképernyőjére
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Így a szülői felület külön app-ikonként jelenik meg a telefonodon, és egy
                koppintással megnyitható.
              </p>
            </div>
            <PWAInstallButton />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-700 leading-relaxed">
            <div className="p-3.5 bg-white border border-slate-200 rounded-lg space-y-1">
              <div className="font-semibold text-slate-900">Android (Google Chrome)</div>
              <p>
                Nyisd meg a szülői linket Chrome-ban → koppints jobb felül a{' '}
                <span className="font-medium">⋮ menüre</span> → válaszd az{' '}
                <span className="font-medium">Alkalmazás telepítése</span> vagy{' '}
                <span className="font-medium">Hozzáadás a kezdőképernyőhöz</span> opciót.
              </p>
            </div>
            <div className="p-3.5 bg-white border border-slate-200 rounded-lg space-y-1">
              <div className="font-semibold text-slate-900">Samsung böngésző</div>
              <p>
                Koppints alul a <span className="font-medium">☰ menüre</span> →{' '}
                <span className="font-medium">Oldal hozzáadása ide</span> →{' '}
                <span className="font-medium">Kezdőképernyő</span>.
              </p>
            </div>
            <div className="p-3.5 bg-white border border-slate-200 rounded-lg space-y-1">
              <div className="font-semibold text-slate-900">iPhone / iPad (Safari)</div>
              <p>
                Koppints alul a <span className="font-medium">Megosztás</span> ikonra →{' '}
                <span className="font-medium">Főképernyőhöz adás</span> →{' '}
                <span className="font-medium">Hozzáadás</span>.
              </p>
            </div>
          </div>
        </div>

        {/* Simple 3-Step Parent Guide */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <div className="text-xs font-semibold text-blue-700">
              1. lépés · Letöltés és telepítés a gyerek telefonján
            </div>
            <h3 className="text-base font-semibold text-slate-900">
              Nyissa meg a letöltött telepítőt
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed">
              Nyissa meg a kész <span className="font-mono">.apk</span> letöltési linket a gyerek
              telefonján (vagy koppintson a letöltött fájlra a{' '}
              <span className="font-medium">Fájlkezelő / Letöltések</span> mappában). Ha a telefon
              biztonsági figyelmeztetést mutat, koppintson a{' '}
              <span className="font-medium">Beállítások</span> gombra, kapcsolja be az{' '}
              <span className="font-medium">Engedélyezés ebből a forrásból</span> opciót, majd
              válassza a <span className="font-medium">Telepítés</span> gombot.
            </p>
          </div>

          <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <div className="text-xs font-semibold text-blue-700">
              2. lépés · Összekapcsolás a szülői felülettel
            </div>
            <h3 className="text-base font-semibold text-slate-900">
              Írja be a telefonon a 6 jegyű kódot
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed">
              Indítsa el a <span className="font-medium">GyerekZár</span> alkalmazást a gyerek
              telefonján. Először adjon meg egy szülői PIN-kódot a telefonon, majd írja be a szülői
              felületről leolvasott 6 jegyű kódot, és koppintson a{' '}
              <span className="font-medium">Készülék összekapcsolása</span> gombra. Több gyerek
              esetén minden telefonon a saját 6 jegyű kódját adja meg.
            </p>
          </div>
        </div>

        {/* Pairing Code Card */}
        <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900">
              Jelenleg kiválasztott telefon összekapcsoló kódja
            </div>
            <p className="text-xs text-slate-600">
              Regisztráció és belépés után minden gyerek telefonjához saját kódot adhat hozzá.
            </p>
          </div>
          <div className="px-4 py-2.5 bg-white border border-slate-200 rounded-xl shrink-0">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Link2 className="w-3.5 h-3.5" />
              <span>{device.childName} kódja</span>
            </div>
            <div className="text-2xl font-mono tabular-nums font-bold tracking-widest text-blue-700 mt-0.5">
              {device.pairingCode}
            </div>
          </div>
        </div>

        {/* Step 3: Exact Phone Settings Paths */}
        <div className="space-y-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                3. lépés · A 3 fontos telefonos engedély bekapcsolása (mit és hol állítson be)
              </h3>
              <p className="text-xs text-slate-500">
                Az alábbi kapcsolókat az Android telefon Beállítások menüjében kell engedélyezni, hogy
                a távoli zárolás és az alkalmazások tiltása biztosan működjön.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white">
            <div className="p-5 space-y-1.5">
              <div className="text-sm font-semibold text-slate-900">
                1. Képernyőzárolási engedély (Eszközadminisztrátor)
              </div>
              <p className="text-sm text-slate-600">
                <span className="font-medium text-slate-800">Mire való?</span> Ettől tudja távolról
                azonnal lezárni a telefont, és megakadályozza, hogy a gyerek törölje az alkalmazást.
              </p>
              <p className="text-sm text-slate-700">
                <span className="font-medium text-slate-900">Hol találja a telefonon?</span>{' '}
                <span className="font-medium">
                  Beállítások → Biztonság és adatvédelem → További biztonsági beállítások →
                  Eszközadminisztrátor alkalmazások → GyerekZár → Aktiválás
                </span>
                .
              </p>
            </div>

            <div className="p-5 space-y-1.5">
              <div className="text-sm font-semibold text-slate-900">
                2. Alkalmazásfigyelő engedély (Kisegítő lehetőségek)
              </div>
              <p className="text-sm text-slate-600">
                <span className="font-medium text-slate-800">Mire való?</span> Ez figyeli, amikor a
                gyerek megnyit egy játékot vagy közösségi appot, és azonnal megállítja a tiltott
                vagy lejárt idejű programokat.
              </p>
              <p className="text-sm text-slate-700">
                <span className="font-medium text-slate-900">Hol találja a telefonon?</span>{' '}
                <span className="font-medium">
                  Beállítások → Kisegítő lehetőségek → Telepített (vagy Letöltött) alkalmazások →
                  GyerekZár → Kapcsoló bekapcsolása
                </span>
                .
              </p>
            </div>

            <div className="p-5 space-y-1.5">
              <div className="text-sm font-semibold text-slate-900">
                3. Képernyőidő-mérő engedély (Használati adatok hozzáférés)
              </div>
              <p className="text-sm text-slate-600">
                <span className="font-medium text-slate-800">Mire való?</span> Ebből számolja ki a
                telefon pontosan, hány percet volt használva a kijelző és az egyes alkalmazások.
              </p>
              <p className="text-sm text-slate-700">
                <span className="font-medium text-slate-900">Hol találja a telefonon?</span>{' '}
                <span className="font-medium">
                  Beállítások → Alkalmazások → Speciális hozzáférés (jobb felső sarok menü) →
                  Használati adatokhoz való hozzáférés → GyerekZár engedélyezése
                </span>
                .
              </p>
            </div>

            <div className="p-5 bg-slate-50/70 space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Smartphone className="w-4 h-4 text-blue-700" />
                Fontos tipp: Akkumulátor-kímélő kikapcsolása (különösen Samsung és Xiaomi
                telefonokon)
              </div>
              <p className="text-sm text-slate-700">
                Hogy a telefon ne kapcsolja ki a háttérben a szülői felügyeletet:{' '}
                <span className="font-medium">
                  Beállítások → Alkalmazások → GyerekZár → Akkumulátor → válassza a „Korlátlan”
                  (nincs korlátozás) opciót
                </span>
                .
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Owner Setup: How to publish ONE direct APK link for parents */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowOwnerSetup((prev) => !prev)}
          className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
        >
          <div>
            <div className="text-sm font-semibold text-slate-900">
              Üzemeltetői beállítás: közvetlen .apk telepítő link készítése a szülőknek
            </div>
            <div className="text-xs text-slate-500">
              Ezt csak Önnek (az oldal tulajdonosának) kell egyszer megcsinálnia, a szülők ebből
              semmit nem látnak.
            </div>
          </div>
          {showOwnerSetup ? (
            <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
          )}
        </button>

        {showOwnerSetup && (
          <div className="border-t border-slate-200 p-6 space-y-5 bg-slate-50/50">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-slate-700 leading-relaxed">
              <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-2">
                <div className="font-semibold text-slate-900">
                  A) Ha ezt a projektet szinkronizálja a GitHubra (pl. mifotohu/GyerekZar)
                </div>
                <ol className="list-decimal list-inside space-y-1 text-slate-700">
                  <li>
                    Szinkronizálja a projektet a GitHubra (a biztonsági korlát miatt a{' '}
                    <span className="font-mono">.github/workflows</span> fájlt egyszer a GitHub
                    oldalán kell létrehozni).
                  </li>
                  <li>
                    A GitHubon kattintson az <span className="font-medium">Add file → Create new file</span>{' '}
                    menüre, írja be névnek:{' '}
                    <span className="font-mono text-xs">.github/workflows/build-apk.yml</span>, és
                    illessze be az alábbi gombbal kimásolható szöveget.
                  </li>
                  <li>
                    Mentés után az <span className="font-medium">Actions</span> fülön 2 perc alatt
                    elkészül a nyilvános letöltési link:{' '}
                    <span className="font-mono text-xs break-all">
                      https://github.com/mifotohu/GyerekZar/releases/latest/download/GyerekZar.apk
                    </span>
                  </li>
                </ol>
              </div>

              <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-2">
                <div className="font-semibold text-slate-900">
                  B) Ha csak a telefonos ZIP csomagot tölti fel
                </div>
                <ol className="list-decimal list-inside space-y-1 text-slate-700">
                  <li>
                    Töltse le az alábbi <span className="font-mono">GyerekZar-Android.zip</span>{' '}
                    csomagot és csomagolja ki.
                  </li>
                  <li>
                    A kicsomagolt mappa tartalmát töltse fel egy nyilvános GitHub tárolóba.
                  </li>
                  <li>
                    A GitHub 2 perc alatt automatikusan kiadja ugyanebben a formában a kész{' '}
                    <span className="font-mono">GyerekZar.apk</span> letöltési linket.
                  </li>
                </ol>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href="/api/android-project.zip"
                download="GyerekZar-Android-APK-Projekt.zip"
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors"
              >
                <Download className="w-4 h-4" />
                Android projekt csomag letöltése (.zip)
              </a>

              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(GITHUB_WORKFLOW_YAML);
                  setCopiedWorkflow(true);
                  window.setTimeout(() => setCopiedWorkflow(false), 2000);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-900 text-sm font-medium rounded-lg transition-colors"
              >
                {copiedWorkflow ? (
                  <Check className="w-4 h-4 text-emerald-700" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                {copiedWorkflow
                  ? 'Workflow kimásolva!'
                  : 'GitHub build-apk.yml szöveg másolása'}
              </button>
            </div>

            {token ? (
              <form
                onSubmit={handleSaveApkUrl}
                className="p-4 bg-white border border-slate-200 rounded-xl space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-sm font-semibold text-slate-900">
                    Kész GyerekZar.apk közvetlen letöltési link beállítása
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setApkInput(
                        'https://github.com/mifotohu/GyerekZar/releases/latest/download/GyerekZar.apk'
                      )
                    }
                    className="text-xs font-medium text-blue-700 hover:text-blue-800"
                  >
                    mifotohu/GyerekZar link beillesztése
                  </button>
                </div>
                <p className="text-xs text-slate-600">
                  Ha a GitHubon már megjelent a zöld pipa az <span className="font-medium">Actions</span>{' '}
                  fülön, mentse el itt a kész <span className="font-mono">.apk</span> linket —
                  ezután a szülők már csak az egyetlen letöltő gombot fogják látni.
                </p>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="url"
                    value={apkInput}
                    onChange={(e) => setApkInput(e.target.value)}
                    placeholder="https://github.com/mifotohu/GyerekZar/releases/latest/download/GyerekZar.apk"
                    className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="submit"
                    disabled={savingApkUrl}
                    className="px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
                  >
                    {savingApkUrl ? 'Mentés...' : 'APK link mentése'}
                  </button>
                </div>
                {apkUrlMessage && (
                  <p
                    className={`text-xs ${
                      apkUrlMessage.type === 'ok' ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {apkUrlMessage.text}
                  </p>
                )}
              </form>
            ) : (
              <p className="text-xs text-slate-600">
                Tipp: Szülői regisztráció / belépés után itt közvetlenül elmentheti a kész{' '}
                <span className="font-mono">.apk</span> letöltési linket.
              </p>
            )}
          </div>
        )}
      </section>

      {/* Collapsible Developer / Source Export Section */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowDeveloper((prev) => !prev)}
          className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
        >
          <div>
            <div className="text-sm font-semibold text-slate-900">
              Csomag fájljainak megtekintése (haladó)
            </div>
            <div className="text-xs text-slate-500">
              A telefonos alkalmazás és az automata APK készítő forrásfájljai.
            </div>
          </div>
          {showDeveloper ? (
            <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
          )}
        </button>

        {showDeveloper && (
          <div className="border-t border-slate-200">
            <div className="px-6 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
                <FileCode2 className="w-4 h-4 text-slate-500" />
                Csomag tartalma
              </div>
              {activeFile && (
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copied ? 'Másolva' : 'Másolás'}
                </button>
              )}
            </div>

            {loading ? (
              <div className="p-8 text-sm text-slate-500">Fájlok betöltése...</div>
            ) : error ? (
              <div className="p-8 text-sm text-red-700">{error}</div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[420px]">
                <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50 divide-y divide-slate-200/70 max-h-[480px] overflow-y-auto">
                  {files.map((file) => {
                    const isSelected = file.path === activeFile?.path;
                    return (
                      <button
                        key={file.path}
                        type="button"
                        onClick={() => setSelectedPath(file.path)}
                        className={`w-full text-left px-4 py-3 transition-colors ${
                          isSelected
                            ? 'bg-white text-blue-700 font-semibold'
                            : 'hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <div className="text-xs font-mono truncate">{file.path}</div>
                        <div className="text-xs text-slate-500 mt-0.5 line-clamp-1 font-normal">
                          {file.description}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="lg:col-span-8 bg-slate-950 text-slate-100 p-5 overflow-auto max-h-[480px]">
                  {activeFile && (
                    <>
                      <div className="text-xs font-mono text-slate-400 pb-3 mb-3 border-b border-slate-800">
                        {activeFile.path}
                      </div>
                      <pre className="text-xs font-mono leading-relaxed whitespace-pre">
                        <code>{activeFile.content}</code>
                      </pre>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
