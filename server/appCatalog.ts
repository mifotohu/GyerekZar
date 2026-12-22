/**
 * A szülői felületen előre felkínált, népszerű alkalmazások listája, és az
 * ebből készülő alapértelmezett szabályok. Korábban a store.ts fájlban volt,
 * innentől külön, hogy a tároló logika áttekinthető maradjon.
 */
import crypto from 'node:crypto';
import type {
  AppCategory,
  AppFilterStatus,
  AppRule,
  ChildDevice,
} from '../src/types/parental.ts';

interface DefaultAppTemplate {
  packageName: string;
  appName: string;
  category: AppCategory;
  teenStatus: AppFilterStatus;
  kidStatus: AppFilterStatus;
  dailyLimitMinutes: number;
}

export const POPULAR_APPS_CATALOG: DefaultAppTemplate[] = [
  {
    packageName: 'com.viber.voip',
    appName: 'Viber',
    category: 'Kommunikáció',
    teenStatus: 'allowed',
    kidStatus: 'allowed',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.whatsapp',
    appName: 'WhatsApp',
    category: 'Kommunikáció',
    teenStatus: 'allowed',
    kidStatus: 'allowed',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.facebook.orca',
    appName: 'Messenger',
    category: 'Kommunikáció',
    teenStatus: 'allowed',
    kidStatus: 'blocked',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.discord',
    appName: 'Discord',
    category: 'Kommunikáció',
    teenStatus: 'limited',
    kidStatus: 'blocked',
    dailyLimitMinutes: 45,
  },
  {
    packageName: 'com.facebook.katana',
    appName: 'Facebook',
    category: 'Közösségi',
    teenStatus: 'blocked',
    kidStatus: 'blocked',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.instagram.android',
    appName: 'Instagram',
    category: 'Közösségi',
    teenStatus: 'limited',
    kidStatus: 'blocked',
    dailyLimitMinutes: 30,
  },
  {
    packageName: 'com.instagram.barcelona',
    appName: 'Threads',
    category: 'Közösségi',
    teenStatus: 'blocked',
    kidStatus: 'blocked',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.pinterest',
    appName: 'Pinterest',
    category: 'Közösségi',
    teenStatus: 'allowed',
    kidStatus: 'allowed',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.zhiliaoapp.musically',
    appName: 'TikTok',
    category: 'Közösségi',
    teenStatus: 'blocked',
    kidStatus: 'blocked',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.snapchat.android',
    appName: 'Snapchat',
    category: 'Közösségi',
    teenStatus: 'blocked',
    kidStatus: 'blocked',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.google.android.youtube',
    appName: 'YouTube',
    category: 'Videó',
    teenStatus: 'limited',
    kidStatus: 'limited',
    dailyLimitMinutes: 45,
  },
  {
    packageName: 'com.netflix.mediaclient',
    appName: 'Netflix',
    category: 'Videó',
    teenStatus: 'allowed',
    kidStatus: 'limited',
    dailyLimitMinutes: 60,
  },
  {
    packageName: 'com.spotify.music',
    appName: 'Spotify',
    category: 'Zene',
    teenStatus: 'allowed',
    kidStatus: 'allowed',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.roblox.client',
    appName: 'Roblox',
    category: 'Játék',
    teenStatus: 'limited',
    kidStatus: 'limited',
    dailyLimitMinutes: 30,
  },
  {
    packageName: 'com.supercell.brawlstars',
    appName: 'Brawl Stars',
    category: 'Játék',
    teenStatus: 'blocked',
    kidStatus: 'blocked',
    dailyLimitMinutes: 0,
  },
  {
    packageName: 'com.mojang.minecraftpe',
    appName: 'Minecraft',
    category: 'Játék',
    teenStatus: 'allowed',
    kidStatus: 'limited',
    dailyLimitMinutes: 45,
  },
  {
    packageName: 'com.android.chrome',
    appName: 'Google Chrome',
    category: 'Böngésző',
    teenStatus: 'allowed',
    kidStatus: 'limited',
    dailyLimitMinutes: 40,
  },
  {
    packageName: 'com.duolingo',
    appName: 'Duolingo',
    category: 'Tanulás',
    teenStatus: 'allowed',
    kidStatus: 'allowed',
    dailyLimitMinutes: 0,
  },
];

export function cloneDefaultApps(profile: 'teen' | 'kid'): AppRule[] {
  return POPULAR_APPS_CATALOG.map((tpl) => {
    const status = profile === 'kid' ? tpl.kidStatus : tpl.teenStatus;
    return {
      id: `app-${tpl.packageName.split('.').pop()}-${crypto.randomUUID().slice(0, 4)}`,
      packageName: tpl.packageName,
      appName: tpl.appName,
      category: tpl.category,
      status,
      dailyLimitMinutes: status === 'limited' ? tpl.dailyLimitMinutes || 30 : 0,
      usedMinutesToday: 0,
    };
  });
}

/**
 * Az időközben bővült alkalmazáslistát hozzáfűzi a meglévő készülékekhez.
 * A szülő által törölt csomagokat soha nem teszi vissza.
 */
export function mergeCatalogIntoDevices(devices: ChildDevice[]): boolean {
  let updated = false;
  for (const dev of devices) {
    if (!Array.isArray(dev.apps)) dev.apps = [];
    const existingPkgs = new Set(dev.apps.map((a) => a.packageName));
    const removedPkgs = new Set(
      (Array.isArray(dev.removedPackages) ? dev.removedPackages : []).map((p) =>
        String(p).toLowerCase().trim()
      )
    );
    for (const tpl of POPULAR_APPS_CATALOG) {
      if (removedPkgs.has(tpl.packageName.toLowerCase().trim())) continue;
      if (!existingPkgs.has(tpl.packageName)) {
        const status = tpl.teenStatus;
        dev.apps.push({
          id: `app-${tpl.packageName.split('.').pop()}-${crypto.randomUUID().slice(0, 4)}`,
          packageName: tpl.packageName,
          appName: tpl.appName,
          category: tpl.category,
          status,
          dailyLimitMinutes: status === 'limited' ? tpl.dailyLimitMinutes || 30 : 0,
          usedMinutesToday: 0,
        });
        updated = true;
      }
    }
  }
  return updated;
}
