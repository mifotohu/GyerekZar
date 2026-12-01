function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function generateInstallGuideHtml(params: {
  serverUrl: string;
  apkDownloadUrl: string | null;
}): string {
  const safeServerUrl = escapeHtml(params.serverUrl);
  const safeApkUrl = params.apkDownloadUrl ? escapeHtml(params.apkDownloadUrl) : null;

  const apkBlock = safeApkUrl
    ? `<div class="highlight-box">
        <div class="label">Közvetlen telefonos alkalmazás letöltési link (gyerek telefonjára):</div>
        <div class="link-box"><a href="${safeApkUrl}" target="_blank" rel="noopener noreferrer">${safeApkUrl}</a></div>
        <p class="small">Nyissa meg ezt a linket a gyerek Android telefonján, és koppintson a letöltött <strong>GyerekZar.apk</strong> fájlra.</p>
      </div>`
    : `<div class="highlight-box warn">
        <div class="label">Megjegyzés a telefonos alkalmazás (APK) fájlról:</div>
        <p class="small">A kész <strong>GyerekZar.apk</strong> fájlt a szülői weboldal <strong>Telepítés és letöltés</strong> fülén vagy az üzemeltető által megadott közvetlen linken tudja letölteni a gyerek telefonjára.</p>
      </div>`;

  return `<!doctype html>
<html lang="hu">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>GyerekZár — Teljes Telepítési és Szülői Útmutató</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 16px 48px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      background: #f8fafc;
      color: #0f172a;
      line-height: 1.6;
    }
    .container {
      max-width: 820px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 32px;
    }
    .header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 20px;
      margin-bottom: 24px;
    }
    h1 {
      margin: 0 0 6px;
      font-size: 24px;
      color: #0f172a;
    }
    .subtitle {
      margin: 0;
      color: #475569;
      font-size: 14px;
    }
    .print-btn {
      background: #1d4ed8;
      color: #ffffff;
      border: 0;
      border-radius: 8px;
      padding: 10px 16px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    .section {
      margin-bottom: 26px;
      padding: 20px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
    }
    h2 {
      margin: 0 0 10px;
      font-size: 18px;
      color: #1e3a8a;
    }
    h3 {
      margin: 14px 0 6px;
      font-size: 15px;
      color: #0f172a;
    }
    p, li { font-size: 14px; color: #334155; }
    ol, ul { margin: 8px 0 0; padding-left: 20px; }
    li { margin-bottom: 6px; }
    .highlight-box {
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 10px;
      padding: 14px 16px;
      margin: 14px 0;
    }
    .highlight-box.warn {
      background: #fffbeb;
      border-color: #fde68a;
    }
    .label {
      font-size: 13px;
      font-weight: 700;
      color: #1e3a8a;
      margin-bottom: 6px;
    }
    .link-box {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 13px;
      word-break: break-all;
    }
    .link-box a { color: #1d4ed8; text-decoration: none; }
    .small { font-size: 13px; margin: 8px 0 0; color: #475569; }
    .path {
      display: inline-block;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 4px 8px;
      font-weight: 600;
      color: #0f172a;
      margin-top: 4px;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .container { border: 0; padding: 0; }
      .print-btn { display: none; }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <h1>GyerekZár — Teljes Telepítési és Használati Útmutató</h1>
        <p class="subtitle">Lépésről lépésre útmutató szülőknek, Play Áruház nélküli telepítéshez és több gyerek telefon kezeléséhez.</p>
      </div>
      <button class="print-btn" onclick="window.print()">Nyomtatás / Mentés PDF-ként</button>
    </div>

    <div class="section">
      <h2>1. A szülői vezérlőoldal elérése és kirakása ikonként a saját telefonjára</h2>
      <p>A szülő saját telefonján (vagy számítógépén) nem kell külön programot telepíteni, a szabályokat a böngészőből irányíthatja:</p>
      <div class="highlight-box">
        <div class="label">Szülői felügyeleti oldal címe:</div>
        <div class="link-box"><a href="${safeServerUrl}" target="_blank" rel="noopener noreferrer">${safeServerUrl}</a></div>
      </div>
      <h3>Így teheti ki külön alkalmazásikonként a saját Android telefonja kezdőképernyőjére:</h3>
      <ol>
        <li>Nyissa meg a fenti linket a saját telefonján a <strong>Google Chrome</strong> böngészőben.</li>
        <li>Koppintson a jobb felső sarokban a <strong>három pöttyre (⋮)</strong>.</li>
        <li>Válassza az <strong>Alkalmazás telepítése</strong> vagy a <strong>Hozzáadás a kezdőképernyőhöz</strong> menüpontot.</li>
        <li>Koppintson a <strong>Telepítés / Hozzáadás</strong> gombra — ezután a GyerekZár kék lakat ikonja megjelenik a telefonja főképernyőjén, és egy koppintással teljes képernyőn nyílik meg.</li>
      </ol>
      <p class="small"><strong>Samsung böngészőben:</strong> alul három vonal (☰) → <em>Oldal hozzáadása ide</em> → <em>Kezdőképernyő</em>. <strong>iPhone Safariban:</strong> alul Megosztás ikon → <em>Főképernyőhöz adás</em>.</p>
    </div>

    <div class="section">
      <h2>2. Szülői regisztráció és a gyerekek telefonjainak felvétele</h2>
      <ol>
        <li>Nyissa meg a szülői oldalt, adja meg a nevét, és válasszon egy <strong>4–8 számjegyű szülői PIN-kódot</strong>. Ezzel védi a beállításokat.</li>
        <li>Belépés után a felső részen láthatja a gyerekek telefonjait. Ha több gyereke van, az <strong>Új gyerek telefon</strong> gombbal mindegyiküknek külön profilt adhat hozzá.</li>
        <li>Minden gyerek telefon kap egy egyedi <strong>6 jegyű összekapcsoló kódot</strong> — ezt kell majd beírni a gyerek telefonján.</li>
      </ol>
    </div>

    <div class="section">
      <h2>3. Telepítés a gyerek Android telefonjára (Play Áruház nélkül)</h2>
      ${apkBlock}
      <ol>
        <li>Töltse le a <strong>GyerekZar.apk</strong> fájlt a gyerek Android telefonjára.</li>
        <li>Nyissa meg a letöltött fájlt (ha eltűnt az értesítés, a telefonon a <strong>Fájlkezelő → Letöltések</strong> mappában találja).</li>
        <li>Ha a telefon azt írja, hogy ismeretlen forrásból nem engedi telepíteni: koppintson a felugró ablakban a <strong>Beállítások</strong> gombra, kapcsolja be az <strong>Engedélyezés ebből a forrásból</strong> kapcsolót, majd lépjen vissza és nyomjon a <strong>Telepítés</strong> gombra.</li>
        <li>Indítsa el a <strong>GyerekZár</strong> alkalmazást a gyerek telefonján, válasszon egy helyi szülői PIN-kódot a telefonra, írja be a szülői felületről leolvasott <strong>6 jegyű kódot</strong>, és koppintson a <strong>Készülék összekapcsolása</strong> gombra.</li>
      </ol>
    </div>

    <div class="section">
      <h2>4. A 3 kötelező telefonos engedély bekapcsolása (mit és hol állítson be)</h2>
      <p>Hogy a gyerek ne tudja megkerülni a szűrést, és a távoli zárolás azonnal működjön, ezt a 3 beállítást kell bekapcsolni a gyerek telefonján:</p>

      <h3>1. Képernyőzárolási engedély (Eszközadminisztrátor)</h3>
      <p>Ettől tudja távolról azonnal lezárni a telefont, és megakadályozza a program véletlen törlését.<br/>
      <span class="path">Beállítások → Biztonság és adatvédelem → További biztonsági beállítások → Eszközadminisztrátor alkalmazások → GyerekZár → Aktiválás</span></p>

      <h3>2. Alkalmazásfigyelő engedély (Kisegítő lehetőségek)</h3>
      <p>Ez figyeli, amikor a gyerek elindít egy játékot vagy közösségi alkalmazást, és azonnal megállítja a tiltott programokat.<br/>
      <span class="path">Beállítások → Kisegítő lehetőségek → Telepített (vagy Letöltött) alkalmazások → GyerekZár → Bekapcsolás</span></p>

      <h3>3. Képernyőidő-mérő engedély (Használati adatok hozzáférés)</h3>
      <p>Ebből számolja a rendszer a pontos napi használati perceket.<br/>
      <span class="path">Beállítások → Alkalmazások → Speciális hozzáférés (jobb felső sarok menü) → Használati adatokhoz való hozzáférés → GyerekZár engedélyezése</span></p>

      <h3>Fontos tipp Samsung és Xiaomi telefonokhoz (Akkumulátor-kímélő kikapcsolása)</h3>
      <p>Hogy a telefon ne állítsa le a háttérben a szülői felügyeletet:<br/>
      <span class="path">Beállítások → Alkalmazások → GyerekZár → Akkumulátor → Korlátlan (nincs korlátozás)</span></p>
    </div>

    <div class="section">
      <h2>5. Mindennapi használat a szülői felületről</h2>
      <ul>
        <li><strong>Távoli zárolás időzítéssel:</strong> Kattintson az Áttekintés fülön a zárolás időtartamára (pl. 15, 30, 60, 120 perc vagy feloldásig), majd a zárolás gombra — a gyerek telefonja azonnal lezár.</li>
        <li><strong>Alkalmazások szűrése:</strong> Az Alkalmazásszűrés fülön gyerekenként egy kattintással állíthatja minden appnál (Viber, TikTok, Instagram, Threads, Facebook, Pinterest, YouTube, játékok), hogy <em>Engedélyezve</em>, <em>Napi limithez kötve</em> vagy <em>Tiltva</em> legyen.</li>
        <li><strong>Napi limit és esti alvásidő:</strong> Az Időkorlátok fülön állítsa be a napi összes képernyőidőt és az esti zárolási időszakot.</li>
      </ul>
    </div>
  </div>
</body>
</html>`;
}
