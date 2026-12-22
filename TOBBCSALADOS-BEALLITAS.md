# Többcsaládos GyerekZár — mit kell beállítanod

Ez a leírás **neked** szól (nem programozóknak). Lépésről lépésre: mit kell
megnyomnod, hogy ki tudd próbálni az új, többcsaládos változatot, és mi
történik, amikor élesítjük.

A kód a **`tobbcsalados`** nevű ágon van. A `main` ág (a jelenleg működő 1.1)
érintetlen.

---

## 1. Mi változott egy mondatban

Eddig egyetlen család használhatta az oldalt. Mostantól **minden család saját
linket kap** (pl. `gyerekzar.vercel.app/cs/kovacsek-k7m2`), és a belépéshez a
**link + a saját PIN-kód** kell. Egy család semmilyen módon nem lát bele egy
másik család adataiba.

Emellett készült egy **`/admin`** oldal (családok listája, letiltás, törlés) és
egy **hibabejelentő** a szülői felületen (szöveg + képernyőkép).

---

## 2. Amit NEM kell csinálnod

- **Nem kell SQL-t futtatni.** A `gyerekzar_state` tábla marad, ahogy van; az
  új változat ugyanebbe a táblába ír, csak több sorba (családonként egybe).
- **Nem kell új Supabase projekt.** A teszteléshez létrehoztam egy külön
  táblát ugyanabban a projektben: `gyerekzar_state_dev`. Az éles sor
  (`main`) így hozzá sem ér a teszthez.
- **Nem kell újrapárosítani a meglévő telefonokat.** A már kiadott APK-k a
  régi 6 jegyű kódjukkal változatlanul működnek.

---

## 3. A kipróbálás (teszt) beállítása — kb. 5 perc

### 3.1 Töltsd fel az ágat

GitHub Desktopban: a bal felső **Current branch** gombnál válaszd a
**`tobbcsalados`** ágat, majd **Push origin**.

Ettől két dolog indul el:

1. **GitHub Actions** — leellenőrzi, hogy a szülői oldal és a telefonos app
   lefordul-e (`check-web` és `build-apk`). Az APK-t **nem** teszi ki a
   `latest` kiadásba, tehát a gyerekek telefonjára nem kerül semmi új.
2. **Vercel** — készít egy külön **próba (Preview) címet** ehhez az ághoz. Ez
   egy `gyerekzar-git-tobbcsalados-...vercel.app` formájú cím, amit a Vercel
   felületén a **Deployments** listában találsz meg.

### 3.2 Add meg a próba beállításokat a Vercelen

**Ez a lépés kell ahhoz, hogy a próbaoldal használható legyen.** Jelenleg a
Vercelen minden beállítás **csak az éles (Production) környezethez** van
felvéve, a próba (Preview) telepítés ezért adatbázis nélkül fut: amit
beregisztrálsz, egy idő után magától eltűnik.

Vercel → a projekt → **Settings → Environment Variables**. Vedd fel ezt a
hármat úgy, hogy **csak a „Preview" pipa legyen bejelölve** (a „Production"-t
vedd ki):

| Név | Honnan vedd az értékét |
|---|---|
| `SUPABASE_URL` | Ugyanaz, mint ami az éles (Production) beállításnál már szerepel — másold át |
| `SUPABASE_SERVICE_KEY` | Szintén ugyanaz, mint az élesnél — másold át |
| `ADMIN_PASSWORD` | Egy általad kitalált jelszó, min. 6 karakter |

> A Vercel az éles értékeket nem mutatja meg utólag. Ha nem emlékszel rájuk, a
> `SZULOI-OLDAL-TELEPITES.md` 1. pontja leírja, hol találod őket a Supabase
> felületén.

> **Az adatbázis-táblával nem kell foglalkoznod.** A próba telepítés magától a
> külön teszt táblába (`gyerekzar_state_dev`) ír, az éles adat (`main` sor) így
> akkor sem sérül, ha valamit elrontasz. Ebben a teszt táblában van egy
> másolat a mostani családodról, tehát valódi méretű adaton tudsz próbálkozni.

> Az `ADMIN_PASSWORD`-öt **te találod ki** — nincs alapértelmezett jelszó, és
> sehol nincs eltárolva. Csak itt, a Vercel beállításai között szerepeljen.

Mentés után a Vercelen a **Deployments** listában az ághoz tartozó legutóbbi
telepítésnél nyomj **Redeploy**-t, hogy az új beállítások érvénybe lépjenek.

Hogy biztosan sikerült-e, nyisd meg a próbaoldalon ezt a címet:
`.../api/health`. Ennek kell megjelennie:

```
"storage":"supabase","storageTable":"gyerekzar_state_dev","adminConfigured":true
```

Ha `"storage":"file"` látszik, akkor a Supabase beállítások még nem értek oda
(nem mentetted a Preview-hoz, vagy nem volt Redeploy).

### 3.3 Próbáld ki

A próba címen (`.../cs/...` nélkül, csak a főcím):

1. **Új család regisztrálása** — adj meg egy kitalált családnevet, szülő nevet
   és PIN-kódot. A végén kiírja a család **saját linkjét**: másold ki.
2. Nyisd meg a kapott linket egy másik böngészőben (vagy inkognitóban) —
   kérnie kell a PIN-kódot.
3. Vegyél fel egy gyerek telefont. Az új párosító kód **8 számjegyű** lesz.
4. Csinálj még egy családot, és nézd meg, hogy a két család nem látja egymást.
5. Nyisd meg a `/admin` oldalt (pl.
   `gyerekzar-git-tobbcsalados-....vercel.app/admin`), lépj be az
   `ADMIN_PASSWORD`-dal: látnod kell a családokat, a linkjüket, a
   regisztráció idejét, a készülékek számát és az utolsó jelzést.
6. A szülői felületen a bal oldali menüben a **Hibabejelentés** pontnál küldj
   egy próbabejelentést képpel. Meg kell jelennie az `/admin` oldalon.

> **Ha a próba cím bejelentkezést kér** (Vercel „Authentication"), az a Vercel
> saját védelme a próba telepítéseken. A böngésződből (ahol be vagy jelentkezve
> a Vercelbe) működni fog; a gyerek telefonja viszont nem tudna rá
> csatlakozni. Ha telefonról is tesztelnél, a Vercelen a
> **Settings → Deployment Protection** alatt kapcsold ki a Preview védelmet,
> vagy a telefonos tesztet hagyd az élesítés utánra.

---

## 4. Élesítés (amikor elégedett vagy)

1. Szólj, és összefésülöm a `tobbcsalados` ágat a `main`-be (vagy GitHub
   Desktopban te is megteheted: **Branch → Merge into current branch**).
2. **Előtte** vedd fel a Vercelen a **Production** környezethez is az
   `ADMIN_PASSWORD`-öt (ugyanúgy, mint fent, csak most a „Production" pipával).
   Mást nem kell: élesben a rendszer magától az eredeti `gyerekzar_state`
   táblát használja.
3. Az első éles kérésnél a rendszer **magától átköltözteti** a mostani
   családodat az új szerkezetbe. A régi sor (`main`) **megmarad érintetlenül**,
   tehát van visszaút.
4. Az átköltöztetett családod kap egy saját linket. Ezt az `/admin` oldalon
   fogod látni (`/cs/...`), és a megszokott PIN-eddel (vagy a `PARENT_PIN`
   értékkel) tudsz belépni rajta.
   **Ezt a linket mentsd el** — ezentúl ez a te családod belépési címe.
5. Az új APK (**1.2**) a szokásos módon felkerül a `latest` kiadásba. A
   gyerekek telefonján: GyerekZár → **Frissítés ellenőrzése**. A frissítés nem
   kötelező a régi családnak; **új családoknak viszont ez kell**, mert csak ez
   fogadja el a 8 számjegyű párosító kódot.

### Ha valami baj van (visszaút)

Vercel → **Deployments** → keresd meg az utolsó jó (1.1-es) éles telepítést →
**... → Promote to Production**. Az éles adatok a `main` sorban érintetlenül
megvannak.

---

## 5. Hibabejelentés e-mailben (opcionális, később is beállítható)

A hibabejelentés **már most is működik**: elmentődik az adatbázisba, és
megjelenik az `/admin` oldalon. Ahhoz, hogy **e-mail is menjen** a
`help@mifoto.hu` címre, egy levélküldő szolgáltatás kell. A legegyszerűbb a
**Resend**:

1. Regisztrálj: https://resend.com (ingyenes csomag: napi 100 levél).
2. **API Keys → Create API Key** → másold ki a `re_...` kezdetű kulcsot.
3. Vercel → Settings → Environment Variables → vedd fel:

   | Név | Érték |
   |---|---|
   | `RESEND_API_KEY` | a `re_...` kulcs |
   | `RESEND_FROM` | `GyerekZar <onboarding@resend.dev>` — vagy a saját domaineden hitelesített cím |

4. **Redeploy**.

A tárgy automatikusan „Gyerekzár hibabejelentés" lesz, a címzett alapból
`help@mifoto.hu` (ezt a `BUGREPORT_EMAIL` változóval lehet átírni).

> A `onboarding@resend.dev` feladó csak próbára jó: a Resend ilyenkor
> **csak a saját, regisztrált e-mail címedre** enged levelet küldeni. Ha a
> `help@mifoto.hu` címre is menjen, a Resendben hitelesíteni kell a
> `mifoto.hu` domaint (Resend → Domains → Add Domain, majd a kiírt DNS
> bejegyzések felvétele). Ezt én nem tudom elvégezni helyetted, mert a
> domain és a Resend-fiók a tiéd.

---

## 6. Két biztonsági észrevétel (nem sürgős, de jó tudni)

1. **Az aláíró kulcs (`signing/gyerekzar.jks`) a nyilvános tárolóban van.**
   Ezzel bárki készíthet olyan APK-t, amit a telefon a te appod frissítésének
   hisz. Jelszava is ismert (`android`). Érdemes lenne GitHub titokként
   (Secret) tárolni a kulcsot a fájl helyett — szólj, ha nekilássunk.
2. **A `gyerekzar_state_backup` táblán nincs bekapcsolva a Supabase
   sorszintű védelme (RLS).** A fő tábládon igen, ezen nem. Aki ismeri a
   projekt nyilvános kulcsát, elvileg olvashatná. Egy soros javítás:

   ```sql
   ALTER TABLE "public"."gyerekzar_state_backup" ENABLE ROW LEVEL SECURITY;
   ```

   (Ezt szándékosan nem futtattam le: a te döntésed, és ha valami mégis
   olvassa azt a táblát, elállíthatja. Szólj, és megcsinálom.)

---

## 7. Összefoglalva, mit kell tenned

- [x] Az ág már fent van a GitHubon (`tobbcsalados`), a Vercel próbaoldala elkészült.
- [ ] Vercel → Settings → Environment Variables → **csak a Preview-hoz**:
      `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` és `ADMIN_PASSWORD` (ezt te találod ki).
- [ ] Vercel → Deployments → **Redeploy** az ághoz tartozó telepítésre.
- [ ] Próbáld ki a 3.3 pont szerint, és írd meg, mit tapasztaltál.
- [ ] Ha jó: `ADMIN_PASSWORD` a **Production**-höz is, majd élesítés.
