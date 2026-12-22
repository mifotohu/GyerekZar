/**
 * Egyszerű kulcs–érték tároló a GyerekZár adataihoz.
 *
 * Egy "sor" = egy azonosító (id) + egy JSON. Két helyen tud tárolni:
 *
 *  - Supabase (Postgres) táblában, ha meg van adva a SUPABASE_URL és a
 *    SUPABASE_SERVICE_KEY. Éles üzemben (Vercel) mindig ez a tároló.
 *  - Helyi fájlokban (DATA_DIR mappa), ha nincs Supabase megadva. Ez csak
 *    fejlesztéshez/teszteléshez kell, mert a Vercel fájlrendszere nem írható.
 *
 * A tábla szerkezete (ezt egyszer kell létrehozni, lásd a telepítési leírást):
 *   id text primary key, data jsonb not null, updated_at timestamptz default now()
 *
 * A többcsaládos változatban a sorok így néznek ki:
 *   'families'            - a családok jegyzéke (név, link, párosító kódok)
 *   'family-<slug>'       - egy család teljes állapota (PIN, készülékek, naplók)
 *   'bugreport-<id>'      - egy hibabejelentés (szöveg + képernyőkép)
 *   'main'                - a RÉGI, egycsaládos sor. Csak olvassuk (átköltöztetés).
 */
import fs from 'node:fs';
import path from 'node:path';

const REMOTE_BASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const REMOTE_KEY = (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_KEY || '').trim();
/**
 * Melyik táblába írunk.
 *
 * Ha a SUPABASE_STATE_TABLE meg van adva, azt használjuk. Ha nincs, akkor a
 * Vercel PRÓBA (preview) telepítései automatikusan a teszt táblába írnak, és
 * csak az éles (production) telepítés nyúl az éles táblához. Így egy elfelejtett
 * beállítás miatt sem írhat próba telepítés az éles adatok közé.
 */
const EXPLICIT_TABLE = (process.env.SUPABASE_STATE_TABLE || '').trim();
const IS_PREVIEW_DEPLOYMENT = (process.env.VERCEL_ENV || '').trim() === 'preview';
const REMOTE_TABLE =
  EXPLICIT_TABLE || (IS_PREVIEW_DEPLOYMENT ? 'gyerekzar_state_dev' : 'gyerekzar_state');

export const remoteStorageEnabled = Boolean(REMOTE_BASE_URL && REMOTE_KEY);
export const storageTableName = REMOTE_TABLE;

const DATA_DIR = process.env.DATA_DIR?.trim()
  ? path.resolve(process.env.DATA_DIR.trim())
  : path.resolve(process.cwd(), '.data');

function remoteHeaders(): Record<string, string> {
  return {
    apikey: REMOTE_KEY,
    Authorization: `Bearer ${REMOTE_KEY}`,
    'Content-Type': 'application/json',
  };
}

function remoteUrl(query = ''): string {
  return `${REMOTE_BASE_URL}/rest/v1/${REMOTE_TABLE}${query}`;
}

function localFile(id: string): string {
  return path.join(DATA_DIR, `${encodeURIComponent(id)}.json`);
}

/** Olvasható-e egyáltalán valami: hasznos a hibaüzenetekhez. */
export function storageKind(): 'supabase' | 'file' {
  return remoteStorageEnabled ? 'supabase' : 'file';
}

export async function readRow<T>(id: string): Promise<T | null> {
  if (!remoteStorageEnabled) {
    try {
      const raw = fs.readFileSync(localFile(id), 'utf-8');
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }
  try {
    const res = await fetch(remoteUrl(`?id=eq.${encodeURIComponent(id)}&select=data&limit=1`), {
      headers: remoteHeaders(),
    });
    if (!res.ok) {
      console.error(`Adatbázis olvasás sikertelen (${id}, HTTP ${res.status}).`);
      return null;
    }
    const rows = (await res.json()) as Array<{ data?: T }>;
    return rows?.[0]?.data ?? null;
  } catch (err) {
    console.error('Adatbázis olvasási hiba:', err instanceof Error ? err.message : err);
    return null;
  }
}

export async function writeRow(id: string, data: unknown): Promise<boolean> {
  if (!remoteStorageEnabled) {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(localFile(id), JSON.stringify(data, null, 2), 'utf-8');
      return true;
    } catch (err) {
      console.error('Helyi mentés hiba:', err instanceof Error ? err.message : err);
      return false;
    }
  }
  try {
    const res = await fetch(remoteUrl(), {
      method: 'POST',
      headers: {
        ...remoteHeaders(),
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify([{ id, data, updated_at: new Date().toISOString() }]),
    });
    if (!res.ok) {
      console.error(
        `Adatbázis mentés sikertelen (${id}, HTTP ${res.status}): ${(await res.text()).slice(0, 300)}`
      );
      return false;
    }
    return true;
  } catch (err) {
    console.error('Adatbázis mentési hiba:', err instanceof Error ? err.message : err);
    return false;
  }
}

export async function deleteRow(id: string): Promise<boolean> {
  if (!remoteStorageEnabled) {
    try {
      fs.rmSync(localFile(id), { force: true });
      return true;
    } catch {
      return false;
    }
  }
  try {
    const res = await fetch(remoteUrl(`?id=eq.${encodeURIComponent(id)}`), {
      method: 'DELETE',
      headers: { ...remoteHeaders(), Prefer: 'return=minimal' },
    });
    return res.ok;
  } catch (err) {
    console.error('Adatbázis törlési hiba:', err instanceof Error ? err.message : err);
    return false;
  }
}
