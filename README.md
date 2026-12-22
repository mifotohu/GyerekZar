# GyerekZár — Egyszerű Szülői Felügyelet

A **GyerekZár** egy egyszerű, magyar nyelvű szülői felügyeleti rendszer Android telefonokra.

## Több család egy oldalon

Minden család saját linket kap (pl. `/cs/kovacsek-k7m2`), és a belépéshez a
**link és a saját PIN-kód együtt** kell. Egy család adataihoz más család nem fér
hozzá. A regisztrációkat (letiltás, törlés) és a hibabejelentéseket az `/admin`
oldal kezeli, külön admin jelszóval. Részletes beállítási leírás:
[TOBBCSALADOS-BEALLITAS.md](TOBBCSALADOS-BEALLITAS.md).

## Hogyan működik?

1. **Szülői felület (bármilyen telefonon / böngészőben):**
   - Nyissa meg a család saját linkjét, lépjen be a PIN-kóddal, és tegye ki ikonként a kezdőképernyőre.
   - Egy gombnyomással zárolhatja vagy feloldhatja a gyerek telefonját, tiltogathatja az alkalmazásokat, és beállíthatja a napi képernyőidőt vagy az esti alvásidőt.
2. **Gyerek telefonja (`gyerekzar.apk`):**
   - Telepítse a `gyerekzar.apk` fájlt a gyerek Android telefonjára.
   - Írja be a szülői felületről leolvasott összekapcsoló kódot (6-8 számjegy, szükség esetén a kapcsolódási címet is).
   - Kapcsolja be a 4 engedélyt (az app sorban mutatja őket piros X-szel / zöld pipával).
   - Párosítás után a védelem **internet nélkül is helyben működik**, internetkapcsolat esetén pedig azonnal szinkronizál a szülői felülettel.

## Alkalmazás törlése a gyerek telefonjáról

Mivel az **Eszközadminisztrátor** védi az appot a véletlen vagy engedély nélküli törléstől, először azt kell kikapcsolni:

1. Nyissa meg a gyerek telefonján a **Beállítások** menüt.
2. Keresse meg a **Biztonság → Eszközadminisztrátori alkalmazások** menüpontot (vagy írja be a Beállítások keresőjébe: `admin`).
3. Koppintson a **GyerekZár** sorra, és válassza a **Kikapcsolás** gombot.
4. Ezután tartsa hosszan nyomva a **GyerekZár** ikont → **Eltávolítás** → **OK**.

## Megjegyzés a Google Cloudról

Ez az alkalmazás nem igényel és nem használ Firebase-t, Cloud SQL-t vagy Google Cloud adatbázist. Korábban létrehozott felesleges Google Cloud projekteket saját magad tudsz törölni a `console.cloud.google.com/cloud-resource-manager` oldalon.
