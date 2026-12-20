# Szülői oldal futtatása GitHubról (Vercel + Supabase)

Cél: a szülői oldal is a GitHub-projektből fusson. Így minden feltöltés (Push)
után **automatikusan frissül a szülői oldal is**, és nem csúszik szét a telefonos
app meg a weboldal.

A felállás: **GitHub** (kód) → **Vercel** (a szülői oldal futtatása) →
**Supabase** (a beállítások tárolása). Az APK-t továbbra is a GitHub Actions
fordítja, és a GitHub Releases-ből töltődik le.

---

## 1. Supabase — kész, nincs vele dolgod

Létrehoztam a **„gyerekzar"** nevű Supabase projektet és benne a
`gyerekzar_state` táblát. A tábla jogosultsága (RLS) úgy van beállítva, hogy
csak a szerver titkos kulcsával lehessen írni/olvasni, kívülről senki.

Amire szükséged lesz a 2. lépésnél:

| Mező | Érték |
|---|---|
| `SUPABASE_URL` | `https://joepjwfakfkbjslxwrpf.supabase.co` |
| `SUPABASE_SERVICE_KEY` | a **service_role** kulcs — Supabase → gyerekzar projekt → **Project Settings → API Keys** |

> A service_role kulcs titkos: csak a Vercel beállításai közé kerüljön. Soha ne
> tedd weboldalra, az APK-ba, vagy nyilvános helyre.

A GTA6-projektet ehhez szüneteltettem (az ingyenes csomagon 2 aktív projekt
lehet). Bármikor visszaállítható a Supabase felületén.

---

## 2. Vercel — a szülői oldal

1. Lépj be: https://vercel.com (GitHub-fiókkal).
2. **Add New… → Project** → importáld a **mifotohu/GyerekZar** projektet.
3. A beállításokat a projektben lévő `vercel.json` adja, neked csak az
   **Environment Variables** részt kell kitöltened:

   | Név | Érték |
   |---|---|
   | `PARENT_PIN` | a szülői belépéshez használt 4–8 számjegyű PIN |
   | `SUPABASE_URL` | `https://joepjwfakfkbjslxwrpf.supabase.co` |
   | `SUPABASE_SERVICE_KEY` | a service_role kulcs az 1. pontból |
   | `PUBLIC_APK_URL` | `https://github.com/mifotohu/GyerekZar/releases/latest/download/gyerekzar.apk` |

4. **Deploy**. Az első telepítés 2–4 perc.

---

## 3. Ellenőrzés

A kapott címen (pl. `https://gyerekzar.vercel.app`):

- a szülői oldalnak be kell töltődnie, és be kell tudnod lépni a PIN-nel,
- a `https://<a te címed>/api/android/version` oldalon a **legfrissebb**
  verziószámnak kell szerepelnie (`"versionName":"1.6"` vagy újabb).

---

## 4. Saját domain (mifoto.hu)

A Vercelen **aldomaint** érdemes használni, pl. `gyerekzar.mifoto.hu`:

1. Vercel → a projekt → **Settings → Domains** → add hozzá: `gyerekzar.mifoto.hu`.
2. A domain szolgáltatódnál vedd fel a Vercel által kiírt **CNAME** rekordot
   (általában: `gyerekzar` → `cname.vercel-dns.com`).
3. A régi `mifoto.hu/gyerekzar` oldalt érdemes átirányítani az új címre, hogy ne
   maradjon két, egymásnak ellentmondó verzió.

> Miért aldomain? A `mifoto.hu/gyerekzar` egy *útvonal* a jelenlegi tárhelyeden —
> azt csak a mostani szolgáltatód tudná a Vercelre továbbküldeni. Az aldomain
> egyetlen DNS-bejegyzés, és azonnal működik.

---

## 5. A szervercím beégetése (fontos!)

Amint megvan a végleges cím (a `.vercel.app` vagy az aldomain), **szólj nekem**:

- beírom a `.github/workflows/build-apk.yml` fájlba (egy sor),
- és ugyanabban a csomagban **kiveszem a telefonos appból a „Szervercím
  módosítása" mezőt**, ahogy kérted.

Addig a telefonon kézzel kell beírni az új címet (GyerekZár → Szervercím
módosítása), majd a szülői oldalon kapott **6 jegyű kóddal** újrapárosítani.

> Az új szerver üres beállításokkal indul, ezért egyszer újra kell párosítani.
> Innentől a Supabase megőrzi az adatokat.

---

## 6. Innentől a napi menet

1. Én módosítom a kódot és emelem a verziószámot.
2. Te a GitHub Desktopban megnyomod a **Push origin** gombot.
3. Ettől magától elindul az APK fordítása (GitHub Actions) **és** a szülői oldal
   frissítése (Vercel).
4. A gyerek telefonján: GyerekZár → **Frissítés ellenőrzése** → telepítés
   felülírással.

---

## Amit őszintén tudnod kell

- **A Vercel nem tud folyamatos kapcsolatot (WebSocket) tartani.** Emiatt a
  szülői oldal és a telefon mostantól **rendszeres lekérdezéssel** frissül:
  a parancsok (zárolás/feloldás) néhány másodperc alatt érnek célba, nem
  azonnal. Cserébe nincs „elalvó" szerver, mint a Rendernél.
- **Kevesebb hálózati kérés:** a telefon mostantól kikapcsolt képernyőnél
  percenként (nem 5 másodpercenként) kérdezi a szervert. Ez azért kell, hogy
  beleférjünk a Vercel ingyenes keretébe. A napi limit és az app-tiltás
  **offline is működik**, mert a telefon helyben tárolja a szabályokat.
- **A kódot helyben nem tudom lefordítani** (nincs ezen a gépen Node), így az
  első Vercel-telepítésnél kiderülhet valami apróság. Ha a Vercel naplójában
  hibát látsz, másold be nekem, és javítom.
- Ha az **AI Studióban** is hozzányúlsz a projekthez és onnan publikálsz, az
  felülírhatja a GitHubon lévő javításokat. Érdemes mostantól csak innen dolgozni.
