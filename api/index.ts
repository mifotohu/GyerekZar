/**
 * Belépési pont a Vercel szerver nélküli (serverless) futtatáshoz.
 *
 * A Vercel minden /api/... kérésnél ezt a fájlt hívja meg, és az Express
 * alkalmazás szolgálja ki. Saját szerver nem indul: azt a server.ts a
 * VERCEL környezeti változó alapján kihagyja.
 */
import app from '../server.ts';

export default app;
