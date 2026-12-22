export function generateInstallGuideText(params: {
  serverUrl: string;
  apkDownloadUrl: string | null;
}): string {
  const apkLine = params.apkDownloadUrl
    ? `Letöltési link (nyisd meg a gyerek Android telefonján):\n${params.apkDownloadUrl}`
    : `A gyerekzar.apk telepítőfájl linkje a szülői felület "Telepítés" menüjében állítható be.`;

  return `GYEREKZÁR — EGYSZERŰ TELEPÍTÉSI ÉS HASZNÁLATI ÚTMUTATÓ
======================================================

Ez az útmutató röviden és érthetően leírja:
1. Hogyan tedd ki a GyerekZár ikont a saját (szülői) telefonodra
2. Hogyan telepítsd a GyerekZár appot a gyerek Android telefonjára
3. Melyik 4 engedélyt kell bekapcsolni a gyerek telefonján
4. Hogyan kapcsolódik össze a két telefon
5. Hogyan tudod később törölni az appot a gyerek telefonjáról


1. SZÜLŐI VEZÉRLŐ IKON KIRAKÁSA A SAJÁT TELEFONODRA
---------------------------------------------------
A szülő telefonjára nem kell külön programot telepíteni. Nyisd meg ezt a címet:
${params.serverUrl}

- Android (Chrome): jobb felül 3 pötty (⋮) -> "Alkalmazás telepítése" vagy "Hozzáadás a kezdőképernyőhöz".
- Samsung böngésző: jobb alul 3 vonal (☰) -> "Oldal hozzáadása ide" -> "Kezdőképernyő".
- iPhone / iPad (Safari): alul középen Megosztás ikon -> "Főképernyőhöz adás".

Mindkét szülő kirakhatja az ikont a saját telefonjára, és ugyanazzal a PIN-kóddal beléphet.


2. TELEPÍTÉS A GYEREK ANDROID TELEFONJÁRA
-----------------------------------------
${apkLine}

Lépések a gyerek telefonján:
1. Töltsd le a gyerekzar.apk fájlt a gyerek telefonjára.
2. Nyisd meg a letöltött fájlt (a felső értesítési sávból vagy a Letöltések mappából).
3. Ha a telefon kér engedélyt ("Ismeretlen alkalmazások telepítése"):
   koppints a "Beállítások" gombra -> kapcsold be az "Engedélyezés ebből a forrásból" kapcsolót -> lépj vissza -> "Telepítés".


3. ÖSSZEKAPCSOLÁS A SZÜLŐI FELÜLETTEL
-------------------------------------
1. Indítsd el a GyerekZár appot a gyerek telefonján.
2. Állíts be egy 4–8 számjegyű helyi szülői PIN-kódot (ez védi a beállításokat a telefonon).
3. Az "Aktív szerver" sorban ellenőrizd, hogy ez a cím szerepel-e:
   ${params.serverUrl}
   (Ha más cím látszik, koppints a "Szervercím módosítása" gombra, és másold be a fenti címet.)
4. Írd be a szülői felületről leolvasott összekapcsoló kódot (6-8 számjegy).
5. Koppints az "Összekapcsolás" gombra. Sikeres kapcsolódáskor az app kiírja a gyerek telefonjának nevét.


4. A 4 ENGEDÉLY BEKAPCSOLÁSA (GYEREK TELEFONJÁN)
------------------------------------------------
A GyerekZár app zöld pipával (✓) mutatja, mi van kész, és piros X-szel (✗), mit kell még bekapcsolni. Koppints sorban a piros sorokra:

1) Megjelenítés más appok felett
   Ettől ugrik fel a tiltó képernyő a letiltott alkalmazások elé.

2) Alkalmazásfigyelő (Kisegítő lehetőségek)
   Ez figyeli a tiltott appok megnyitását.
   FONTOS (Android 13–15): Ha a kapcsoló szürke, koppints az appban az "App infó" gombra -> jobb felül 3 pötty (⋮) -> "Korlátozott beállítások engedélyezése", majd kapcsold be a Kisegítő lehetőségeknél.

3) Eszközadminisztrátor
   Ettől tudod távolról zárolni a telefont, és védi az appot az engedély nélküli törléstől.

4) Használati adatok hozzáférés
   Ebből számolja a napi képernyőidőt (internet nélkül is helyben működik).

Ajánlott 5. lépés (Samsung, Xiaomi, Redmi telefonokon):
   Akkumulátor -> állítsd "Korlátlan" módba, hogy a telefon ne állítsa le a háttérben.


5. HOGYAN TÖRÖLHETŐ AZ APP A GYEREK TELEFONJÁRÓL?
-------------------------------------------------
Mivel az Eszközadminisztrátor védi a törléstől, először azt kell kikapcsolni:

1. A gyerek telefonján nyisd meg a "Beállítások" menüt.
2. Keresd meg a "Biztonság" (vagy Samsungon: "Biztonság és adatvédelem" -> "Egyéb biztonsági beállítások") -> "Eszközadminisztrátori alkalmazások" menüpontot.
   (Gyorsabb módszer: a Beállítások keresőjébe írd be, hogy "admin".)
3. Koppints a "GyerekZár" sorra, és válaszd a "Kikapcsolás" gombot.
4. Ezután tartsd hosszan nyomva a GyerekZár ikont a telefon főképernyőjén (vagy Beállítások -> Alkalmazások -> GyerekZár) -> "Eltávolítás" -> "OK".
`;
}
