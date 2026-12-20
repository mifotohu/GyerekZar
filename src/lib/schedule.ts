import type { ScheduleRule } from '../types/parental';

/**
 * A mai napra érvényes napi képernyőidő-keret.
 * Hétvégén (szombat, vasárnap) a külön hétvégi keret, ha a szülő bekapcsolta.
 */
export function effectiveDailyLimitMinutes(
  schedule: ScheduleRule,
  now: Date = new Date()
): number {
  const day = now.getDay(); // 0 = vasárnap, 6 = szombat
  const isWeekend = day === 0 || day === 6;
  if (
    isWeekend &&
    schedule.weekendLimitEnabled === true &&
    typeof schedule.weekendDailyScreenTimeLimitMinutes === 'number' &&
    Number.isFinite(schedule.weekendDailyScreenTimeLimitMinutes)
  ) {
    return schedule.weekendDailyScreenTimeLimitMinutes;
  }
  return schedule.dailyScreenTimeLimitMinutes;
}
