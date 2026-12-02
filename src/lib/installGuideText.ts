export function generateInstallGuideText(params: {
  serverUrl: string;
  apkDownloadUrl: string | null;
}): string {
  const apkLine = params.apkDownloadUrl
    ? `Közvetlen letöltési link (nyisd meg a gyerek Android telefonján):\n${params.apkDownloadUrl}`
    : `A telepítőfájlt (gyerekzar.apk) az üzemeltetőtől kapott közvetlen linken vagy a szülői felület "Telepítés a telefonra" fülén tudod letölteni a gyerek telefonjára.`;

  return `GYEREKZÁR — TELEPÍTÉSI ÉS HASZNÁLATI ÚTMUTATÓ
============================================

Ez az útmutató lépésről lépésre leírja:
1. Hogyan tedd ki a szülői vezérlőt ikonként a saját telefonodra
2. Hogyan állítsd be a szülői fiókot és a gyerekek telefonjait
3. Hogyan telepítsd a GyerekZár appot a gyerek Android telefonjára (Play Áruház nélkül)
4. Melyik 4 telefonos engedélyt kell bekapcsolni (közvetlenül az appból)
5. Hogyan használd a mindennapokban


1. SZÜLŐI VEZÉRLŐOLDAL ELÉRÉSE ÉS IKON KIRAKÁSA A MOBILODRA
-----------------------------------------------------------
A szülő saját telefonján NEM kell külön programot telepíteni. A szülői felületet egyszerűen ki tudod tenni egy kék GyerekZár ikonként a telefonod kezdőképernyőjére, így úgy nyílik meg egyetlen koppintással, mint egy külön alkalmazás.

Szülői felület címe:
${params.serverUrl}

A) Android telefonon — Google Chrome böngészőben:
  1. Nyisd meg a fenti linket a telefonod Chrome böngészőjében.
  2. Koppints a jobb felső sarokban a három pöttyre (⋮).
  3. Válaszd az "Alkalmazás telepítése" vagy "Hozzáadás a kezdőképernyőhöz" menüpontot.
     (Ha két opció jelenik meg, az "Alkalmazás telepítése" teljes képernyős appként rakja ki.)
  4. Koppints a "Telepítés" / "Hozzáadás" gombra.
  5. Az ikon megjelenik a főképernyődön (ha nem az első oldalon van, lapozz jobbra).

B) Samsung telefonon — Samsung Internet böngészőben:
  1. Nyisd meg a fenti linket a Samsung böngészőben.
  2. Koppints a képernyő jobb alsó sarkában a három vonalra (☰).
  3. Válaszd az "Oldal hozzáadása ide" -> "Kezdőképernyő" menüpontot.
  4. Hagyd a nevét GyerekZár-nak, majd nyomj a "Hozzáadás" gombra.

C) iPhone / iPad készüléken — Safari böngészőben:
  (Fontos: iPhone-on a Safari böngészőből csináld, ne Chrome-ból!)
  1. Nyisd meg a fenti linket Safariban.
  2. Koppints alul középen a Megosztás ikonra (négyzet felfelé mutató nyíllal).
  3. Görgess lejjebb a listában, és válaszd a "Főképernyőhöz adás" lehetőséget.
  4. Jobb felül koppints a "Hozzáadás" gombra.

Tipp: Mindkét szülő (anya és apa) kirakhatja ezt az ikont a saját telefonjára. Ugyanazzal a szülői PIN-kóddal mindketten ugyanazt a családi vezérlőt érik el.


2. SZÜLŐI REGISZTRÁCIÓ ÉS TÖBB GYEREK FELVÉTELE
-----------------------------------------------
1. Nyisd meg a szülői oldalt a kitett ikonról vagy böngészőből.
2. Első alkalommal add meg a neved, és állíts be egy 4–8 számjegyű szülői PIN-kódot.
   (Ezzel véded a beállításokat, a gyerek ne tudja meg.)
3. Belépés után felül látod a felvett gyerekek telefonjait.
   Ha több gyereke van, az "+ Új gyerek telefon" gombbal mindegyiküknek külön profilt adhatsz hozzá.
4. Minden gyerek profilhoz tartozik egy egyedi 6 jegyű összekapcsoló kód — erre lesz szükség a gyerek telefonján.


3. TELEPÍTÉS A GYEREK ANDROID TELEFONJÁRA (PLAY ÁRUHÁZ NÉLKÜL)
--------------------------------------------------------------
${apkLine}

Telepítési lépések a gyerek telefonján:
1. Töltsd le a gyerekzar.apk fájlt a gyerek Android telefonjára.
2. Koppints a letöltött fájlra az értesítési sávban, vagy nyisd meg a telefonon a "Fájlkezelő -> Letöltések" mappából.
3. Ha a telefon biztonsági figyelmeztetést mutat ("Ismeretlen alkalmazások telepítése"):
   - Koppints a felugró ablakban a "Beállítások" gombra.
   - Kapcsold be az "Engedélyezés ebből a forrásból" kapcsolót.
   - Lépj vissza egyet, majd nyomj a "Telepítés" gombra.
4. Indítsd el a GyerekZár alkalmazást a gyerek telefonján:
   - Állíts be egy helyi szülői PIN-kódot a telefonon (feloldáshoz vészhelyzetben).
   - Írd be a szülői felületről leolvasott 6 jegyű összekapcsoló kódot.
   - Koppints az "Összekapcsolás" gombra — az app azonnal kiírja, ha élő kapcsolat létrejött és hány tiltott app szinkronizálódott.


4. A 4 KÖTELEZŐ TELEFONOS ENGEDÉLY BEKAPCSOLÁSA (GYEREK TELEFONJÁN)
------------------------------------------------------------------
A GyerekZár alkalmazás automatikusan mutatja zöld pipával (✓) vagy piros X-szel (✗), melyik engedély hiányzik még. Csak koppints sorban a piros sorokra:

1) Megjelenítés más appok felett
   Mire való? Ettől tud felugrani a tiltó képernyő a Facebook, Instagram vagy TikTok elé Android 10–15 telefonokon.

2) Alkalmazásfigyelő engedély (Kisegítő lehetőségek)
   Mire való? Ez figyeli a tiltott appok indítását és azonnal kilép belőlük.
   FONTOS (Android 13–15): Ha a kapcsoló szürke és nem engedi bekapcsolni, koppints az appban az "App infó" gombra -> jobb felső sarok három pötty (⋮) -> "Korlátozott beállítások engedélyezése", majd kapcsold be a Kisegítő lehetőségeknél.

3) Eszközadminisztrátor
   Mire való? Ettől tudod távolról azonnal lezárni a telefont, és megakadályozza, hogy a gyerek törölje az appot.

4) Használati adatok hozzáférés
   Mire való? Ebből számolja ki a napi képernyőidőt, és másodlagos háttérfigyelőként is védi a tiltott appokat.

5) Akkumulátor: Korlátlan (ajánlott Samsung, Xiaomi, Redmi telefonokon)
   Hogy a telefon ne állítsa le a háttérben a GyerekZár-t, az 5. gombra koppintva állítsd "Korlátlan" módba.


5. MINDENNAPI HASZNÁLAT A SZÜLŐI FELÜLETRŐL
-------------------------------------------
- Gyerekek közötti váltás: A felső sávban válaszd ki, melyik gyereked telefonját szeretnéd állítani.
- Távoli azonnali zárolás: A "Kezdőlap & Zárolás" fülön válaszd ki az időtartamot (pl. 15, 30, 60, 120 perc vagy feloldásig), majd nyomj a zárolás gombra — a gyerek telefonja azonnal zárol.
- Alkalmazások tiltása / limitálása: Az "Alkalmazások tiltása" fülön appokra bontva (TikTok, Instagram, Threads, Viber, Facebook, Pinterest, Snapchat, YouTube, játékok) állíthatod, hogy Engedélyezve, Napi limithez kötve vagy Tiltva legyen. Saját alkalmazást is hozzáadhatsz.
- Napi időkorlát és esti alvásidő: A "Napi időkorlát & Esti zár" fülön beállíthatod a napi összes képernyőidőt és az automatikus esti lezárást (pl. 21:00 – 07:00).
- Lezárás előtti figyelmeztetés: Az utolsó 5, 3 és 1 percben a gyerek telefonjának felső részén 10 másodpercig diszkréten villogó piros csík jelenik meg az "X perced maradt!" üzenettel, majd eltűnik.
- Szülői PIN csere és kijelentkezés: A "Szülői PIN-kód" fülön módosíthatod a PIN-kódot vagy lezárhatod a munkamenetet.
`;
}
