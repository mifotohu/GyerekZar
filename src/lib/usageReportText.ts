import type { ChildDevice } from '../types/parental';

function formatStatusLabel(status: 'allowed' | 'blocked' | 'limited', limitMinutes: number): string {
  if (status === 'blocked') return 'Tiltva';
  if (status === 'limited') return `Napi limit: ${limitMinutes} perc`;
  return 'Engedélyezve';
}

export function generateDailyUsageReportText(device: ChildDevice, now = new Date()): string {
  const dateStr = now.toLocaleDateString('hu-HU', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const timeStr = now.toLocaleTimeString('hu-HU', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const sortedApps = [...device.apps].sort((a, b) => {
    if (b.usedMinutesToday !== a.usedMinutesToday) {
      return b.usedMinutesToday - a.usedMinutesToday;
    }
    return a.appName.localeCompare(b.appName, 'hu');
  });

  const usedApps = sortedApps.filter((a) => a.usedMinutesToday > 0);
  const unusedApps = sortedApps.filter((a) => a.usedMinutesToday === 0);

  const lines: string[] = [
    `GYEREKZÁR — NAPI HASZNÁLATI LISTA`,
    `================================`,
    `Gyerek: ${device.childName}`,
    `Készülék: ${device.deviceName}`,
    `Dátum: ${dateStr} (${timeStr})`,
    `Összes mai képernyőidő: ${device.schedule.usedScreenTimeTodayMinutes} / ${device.schedule.dailyScreenTimeLimitMinutes} perc`,
    `Esti pihenőidő: ${device.schedule.bedtimeEnabled ? `${device.schedule.bedtimeStart} – ${device.schedule.bedtimeEnd}` : 'kikapcsolva'}`,
    '',
    'MA HASZNÁLT ALKALMAZÁSOK:',
    '-------------------------',
  ];

  if (usedApps.length === 0) {
    lines.push('- Ma még nem volt rögzített alkalmazáshasználat.');
  } else {
    for (const app of usedApps) {
      lines.push(
        `- ${app.appName}: ${app.usedMinutesToday} perc (${formatStatusLabel(app.status, app.dailyLimitMinutes)})`
      );
    }
  }

  if (unusedApps.length > 0) {
    lines.push('', 'TOVÁBBI SZŰRT ALKALMAZÁSOK (0 PERC MA):', '--------------------------------------');
    for (const app of unusedApps) {
      lines.push(
        `- ${app.appName}: 0 perc (${formatStatusLabel(app.status, app.dailyLimitMinutes)})`
      );
    }
  }

  return `${lines.join('\n')}\n`;
}
