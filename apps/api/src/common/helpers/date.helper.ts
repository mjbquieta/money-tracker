import { RecurrenceFrequency } from '@prisma/client';

export interface MonthBounds {
  start: Date;
  end: Date;
  startStr: string;
  endStr: string;
  daysInMonth: number;
}

function formatInTimezone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function resolveLocalToday(
  timezone?: string,
  now: Date = new Date(),
): string {
  const candidate = timezone?.trim();
  if (candidate) {
    try {
      return formatInTimezone(now, candidate);
    } catch {
      // Invalid IANA timezone; fall back to UTC
    }
  }
  return formatInTimezone(now, 'UTC');
}

export function parseCalendarDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function formatCalendarDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getMonthBounds(month: string): MonthBounds {
  const [year, monthNum] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
  const start = new Date(Date.UTC(year, monthNum - 1, 1));
  const end = new Date(Date.UTC(year, monthNum - 1, daysInMonth));

  return {
    start,
    end,
    startStr: formatCalendarDate(start),
    endStr: formatCalendarDate(end),
    daysInMonth,
  };
}

export function getPreviousMonth(month: string, offset = 1): string {
  const [year, monthNum] = month.split('-').map(Number);
  const target = new Date(Date.UTC(year, monthNum - 1 - offset, 1));
  const targetYear = target.getUTCFullYear();
  const targetMonth = String(target.getUTCMonth() + 1).padStart(2, '0');
  return `${targetYear}-${targetMonth}`;
}

export function advanceRecurrenceDate(
  currentDateStr: string,
  anchorDateStr: string,
  frequency: RecurrenceFrequency,
): string {
  const [year, month, day] = currentDateStr.split('-').map(Number);
  const [, anchorMonth, anchorDay] = anchorDateStr.split('-').map(Number);

  switch (frequency) {
    case 'DAILY':
      return formatCalendarDate(new Date(Date.UTC(year, month - 1, day + 1)));
    case 'WEEKLY':
      return formatCalendarDate(new Date(Date.UTC(year, month - 1, day + 7)));
    case 'BIWEEKLY':
      return formatCalendarDate(new Date(Date.UTC(year, month - 1, day + 14)));
    case 'MONTHLY': {
      const targetStart = new Date(Date.UTC(year, month, 1));
      const targetYear = targetStart.getUTCFullYear();
      const targetMonthIndex = targetStart.getUTCMonth();
      const lastDayOfTargetMonth = new Date(
        Date.UTC(targetYear, targetMonthIndex + 1, 0),
      ).getUTCDate();
      const clampedDay = Math.min(anchorDay, lastDayOfTargetMonth);
      return formatCalendarDate(
        new Date(Date.UTC(targetYear, targetMonthIndex, clampedDay)),
      );
    }
    case 'YEARLY': {
      const targetYear = year + 1;
      const targetMonthIndex = anchorMonth - 1;
      const lastDayOfTargetMonth = new Date(
        Date.UTC(targetYear, targetMonthIndex + 1, 0),
      ).getUTCDate();
      const clampedDay = Math.min(anchorDay, lastDayOfTargetMonth);
      return formatCalendarDate(
        new Date(Date.UTC(targetYear, targetMonthIndex, clampedDay)),
      );
    }
  }
}

export function decimalToNumber(value: unknown): number {
  if (value === null || value === undefined) {
    return 0;
  }

  let num: number;
  if (typeof value === 'number') {
    num = value;
  } else if (
    typeof value === 'object' &&
    'toNumber' in value &&
    typeof (value as { toNumber: unknown }).toNumber === 'function'
  ) {
    num = (value as { toNumber: () => number }).toNumber();
  } else {
    num = Number(value);
  }

  if (!Number.isFinite(num) || num === 0) {
    return 0;
  }

  const sign = num < 0 ? -1 : 1;
  return (sign * Math.round((Math.abs(num) + Number.EPSILON) * 100)) / 100;
}
