# Szülői oldal futtatása a GitHubról (Render)

Cél: a szülői oldal is innen, a GitHub-projektből fusson. Így minden
feltöltés (Push) után **automatikusan frissül a szülői oldal is**, nem kell
többé kézzel publikálni, és nem csúszik szét a telefonos app meg a weboldal.

A lépések egyszeriek. Utána már csak a GitHub Desktopban kell a **Push origin**.

---

## 1. Tartós tároló (Supabase tábla) — hogy ne vesszenek el a beállítások

Az ingyenes tárhelyeken a szerver „memóriája” újraindításkor kiürül. Ezért a
beállításokat (párosítás, PIN, szabályok, limitek) egy adatbázisba is mentjük.

1. Nyisd meg a Supabase projektedet → bal oldalt **SQL Editor** → **New query**.
2. Másold be és futtasd (**Run**):

```sql
create table if not exists public.gyerekzar_state (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.gyerekzar_state enable row level security;
```

3. Ezután **Project Settings → API**, és jegyezd fel két adatot:
   - **Project URL** (pl. `https://abcdefgh.supabase.co`)
   - **service_role** kulcs (a hosszú titkos kulcs — ez csak a szerverhez kell,
     soha ne kerüljön ki weboldalra vagy a telefonra)

> A tábla jogosultsága (RLS) úgy van beállítva, hogy csak a szerver titkos
> kulcsával lehessen írni/olvasni, kívülről senki nem fér hozzá.

---

## 2. Tárhely (Render) — a szülői oldal futtatása

1. Regisztrálj/lépj be: https://render.com (GitHub-fiókkal is megy).
2. **New + → Blueprint** → válaszd ki a **mifotohu/GyerekZar** projektet.
   (A projektben lévő `render.yaml` fájlból magától kitölti a beállításokat.)
3. Amit be kell írni (a többi magától kitöltődik):

   | Mező | Érték |
   |---|---|
   | `PARENT_PIN` | a szülői belépéshez használt 4–8 számjegyű PIN |
   | `SUPABASE_URL` | az 1. pontban feljegyzett Project URL |
   | `SUPABASE_SERVICE_KEY` | az 1. pontban feljegyzett service_role kulcs |
   | `APP_URL` | egyelőre hagyd üresen (a 4. pontban töltjük ki) |

4. **Apply / Create** — az első telepítés 3–5 perc.

---

## 3. Ellenőrzés

A kapott cím (pl. `https://gyerekzar.onrender.com`) megnyitása után:

- a szülői oldalnak be kell töltődnie,
- a `https://<a te címed>/api/android/version` oldalon a **legfrissebb
  verziószámnak** kell szerepelnie (`"versionName":"1.5"` vagy újabb).

---

## 4. A cím beállítása

1. Renderen a szolgáltatás **Environment** fülén az `APP_URL` értéke legyen a
   saját címed (pl. `https://gyerekzar.onrender.com`), majd mentés.
   Ez kell ahhoz, hogy a telepítési útmutató és a QR/link jól működjön.
2. A gyerek telefonján a GyerekZár appban: **Szervercím módosítása** → írd be
   az új címet.
3. A szülői oldalon vedd fel a gyereket/készüléket, és a kapott **6 jegyű
   párosító kóddal** párosítsd újra a telefont.

> Az új szerver üres beállításokkal indul, ezért egyszer újra kell párosítani.
> Ez az utolsó alkalom: innentől a Supabase megőrzi az adatokat.

4. **Szólj nekem az új címről**, és beégetem az APK-ba is — így az ezután
   készülő telepítőknél már nem kell kézzel beírni a szervercímet.

---

## 5. Innentől a napi menet

1. Én módosítom a kódot és emelem a verziószámot.
2. Te a GitHub Desktopban megnyomod a **Push origin** gombot.
3. Ettől **magától** elindul:
   - a telefonos APK fordítása (GitHub Actions),
   - és a szülői oldal frissítése (Render).
4. A gyerek telefonján: GyerekZár → **Frissítés ellenőrzése** → telepítés
   felülírással.

---

## Amit tudni érdemes (őszintén)

- **Az ingyenes Render-csomag „elalszik”**, ha 15 percig nincs forgalma.
  Amíg a gyerek telefonja be van kapcsolva, 5 másodpercenként kérdezi a
  szervert, így ébren marad. Alvás után az első kérés ~1 perc, addig a távoli
  zárolás késhet. A telefon ettől függetlenül **offline is zárol** (a
  szabályokat helyben tárolja).
- Az ingyenes csomag havi óraszáma épp elég egy folyamatosan futó
  szolgáltatásra, de ha több szolgáltatást is indítasz ugyanazon a fiókon,
  elfogyhat.
- Ha az AI Studióban is hozzányúlsz a projekthez és onnan publikálsz, az
  **felülírhatja** a GitHubon lévő változtatásokat. Ha ez a GitHubos út
  beválik, érdemes a továbbiakban csak innen dolgozni.
